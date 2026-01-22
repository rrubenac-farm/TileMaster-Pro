# Database Schema - TileMaster Pro

## Overview

PostgreSQL 15+ with PostGIS 3.3+ extension for spatial data support.

---

## Core Tables

### Organizations & Users

```sql
-- Organizations (contractors, companies)
CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    address JSONB,
    phone VARCHAR(50),
    email VARCHAR(255),
    logo_url TEXT,
    settings JSONB DEFAULT '{}',
    subscription_tier VARCHAR(50) DEFAULT 'free',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    first_name VARCHAR(100),
    last_name VARCHAR(100),
    role VARCHAR(50) NOT NULL DEFAULT 'designer', -- admin, designer, field_crew, viewer
    phone VARCHAR(50),
    avatar_url TEXT,
    preferences JSONB DEFAULT '{}',
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_org ON users(organization_id);
CREATE INDEX idx_users_email ON users(email);
```

### Client Hierarchy

```sql
-- Clients (landowners, farmers)
CREATE TABLE clients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    contact_name VARCHAR(255),
    phone VARCHAR(50),
    email VARCHAR(255),
    address JSONB,
    notes TEXT,
    tags TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_clients_org ON clients(organization_id);

-- Farms
CREATE TABLE farms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    client_id UUID REFERENCES clients(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    location GEOGRAPHY(POINT, 4326),
    boundary GEOGRAPHY(POLYGON, 4326),
    total_acres DECIMAL(10,2),
    county VARCHAR(100),
    state VARCHAR(50),
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_farms_client ON farms(client_id);
CREATE INDEX idx_farms_location ON farms USING GIST(location);

-- Fields
CREATE TABLE fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id UUID REFERENCES farms(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    boundary GEOGRAPHY(POLYGON, 4326),
    legal_description TEXT,
    acres DECIMAL(10,2),
    fsa_tract VARCHAR(50),
    fsa_field VARCHAR(50),
    
    -- Soil information
    dominant_soil_type VARCHAR(100),
    soil_data JSONB, -- Detailed soil layers, SSURGO data
    
    -- Drainage status
    drainage_status VARCHAR(50) DEFAULT 'unassessed', -- unassessed, undrained, partial, complete
    
    notes TEXT,
    tags TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_fields_farm ON fields(farm_id);
CREATE INDEX idx_fields_boundary ON fields USING GIST(boundary);
```

### Survey Data

```sql
-- Survey projects
CREATE TABLE surveys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_id UUID REFERENCES fields(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    survey_date DATE,
    surveyor VARCHAR(255),
    equipment VARCHAR(255),
    
    -- Coordinate system info
    horizontal_crs INTEGER, -- EPSG code
    vertical_crs INTEGER,
    geoid_model VARCHAR(50),
    
    -- Quality metrics
    point_count INTEGER,
    average_accuracy DECIMAL(6,3),
    
    status VARCHAR(50) DEFAULT 'draft', -- draft, validated, locked
    notes TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_surveys_field ON surveys(field_id);

-- Survey points
CREATE TABLE survey_points (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    survey_id UUID REFERENCES surveys(id) ON DELETE CASCADE,
    
    -- Location (always stored as WGS84)
    location GEOGRAPHY(POINTZ, 4326) NOT NULL,
    
    -- Original coordinates (as surveyed)
    original_x DECIMAL(15,6),
    original_y DECIMAL(15,6),
    original_z DECIMAL(10,4),
    
    -- Point metadata
    point_number INTEGER,
    code VARCHAR(50),
    point_type VARCHAR(50) NOT NULL, -- ground_shot, outlet, inlet, obstruction, etc.
    description TEXT,
    
    -- Accuracy
    horizontal_accuracy DECIMAL(6,3),
    vertical_accuracy DECIMAL(6,3),
    fix_type VARCHAR(20), -- rtk_fixed, rtk_float, dgps, autonomous
    
    -- Timestamp
    collected_at TIMESTAMPTZ,
    
    -- Additional attributes
    attributes JSONB DEFAULT '{}',
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_survey_points_survey ON survey_points(survey_id);
CREATE INDEX idx_survey_points_location ON survey_points USING GIST(location);
CREATE INDEX idx_survey_points_type ON survey_points(point_type);

-- Breaklines
CREATE TABLE survey_breaklines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    survey_id UUID REFERENCES surveys(id) ON DELETE CASCADE,
    geometry GEOGRAPHY(LINESTRINGZ, 4326) NOT NULL,
    breakline_type VARCHAR(50), -- ridge, valley, road, ditch, boundary
    description TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_breaklines_survey ON survey_breaklines(survey_id);
CREATE INDEX idx_breaklines_geom ON survey_breaklines USING GIST(geometry);
```

### Terrain Models

```sql
-- Generated terrain surfaces
CREATE TABLE terrain_surfaces (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    survey_id UUID REFERENCES surveys(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    
    -- Surface data (stored as binary for performance)
    tin_data BYTEA, -- Serialized TIN structure
    
    -- Metadata
    point_count INTEGER,
    triangle_count INTEGER,
    min_elevation DECIMAL(10,4),
    max_elevation DECIMAL(10,4),
    bounding_box GEOGRAPHY(POLYGON, 4326),
    
    -- Generation parameters
    generation_params JSONB,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_terrain_survey ON terrain_surfaces(survey_id);

-- Contours (generated from terrain)
CREATE TABLE contours (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    terrain_id UUID REFERENCES terrain_surfaces(id) ON DELETE CASCADE,
    geometry GEOGRAPHY(LINESTRING, 4326) NOT NULL,
    elevation DECIMAL(10,4) NOT NULL,
    contour_type VARCHAR(20), -- index, intermediate
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_contours_terrain ON contours(terrain_id);
CREATE INDEX idx_contours_geom ON contours USING GIST(geometry);
CREATE INDEX idx_contours_elevation ON contours(elevation);
```

### Tile Designs

```sql
-- Design projects
CREATE TABLE designs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_id UUID REFERENCES fields(id) ON DELETE CASCADE,
    survey_id UUID REFERENCES surveys(id),
    terrain_id UUID REFERENCES terrain_surfaces(id),
    
    name VARCHAR(255) NOT NULL,
    description TEXT,
    
    -- Design parameters
    design_params JSONB NOT NULL, -- spacing, depths, grades, etc.
    
    -- Status
    status VARCHAR(50) DEFAULT 'draft', -- draft, review, approved, as_built
    version INTEGER DEFAULT 1,
    
    -- Summary stats (denormalized for quick access)
    summary JSONB,
    
    -- Cost estimate
    cost_estimate JSONB,
    
    -- AI-generated flag
    ai_generated BOOLEAN DEFAULT FALSE,
    ai_score DECIMAL(5,2),
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id),
    approved_by UUID REFERENCES users(id),
    approved_at TIMESTAMPTZ
);

CREATE INDEX idx_designs_field ON designs(field_id);
CREATE INDEX idx_designs_status ON designs(status);

-- Tile lines (mains and laterals)
CREATE TABLE tile_lines (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    design_id UUID REFERENCES designs(id) ON DELETE CASCADE,
    
    -- Geometry with elevation
    geometry GEOGRAPHY(LINESTRINGZ, 4326) NOT NULL,
    
    -- Line classification
    line_type VARCHAR(20) NOT NULL, -- main, submain, lateral
    line_name VARCHAR(100),
    
    -- Hydraulic properties
    pipe_size DECIMAL(6,2), -- inches
    pipe_material VARCHAR(50),
    manning_n DECIMAL(6,4),
    
    -- Calculated values
    length DECIMAL(10,2), -- feet
    average_grade DECIMAL(6,4), -- percent
    min_grade DECIMAL(6,4),
    max_grade DECIMAL(6,4),
    capacity DECIMAL(10,4), -- cfs
    drainage_area DECIMAL(10,2), -- acres
    
    -- Depth info
    min_cover DECIMAL(6,2),
    max_cover DECIMAL(6,2),
    average_cover DECIMAL(6,2),
    
    -- Parent relationship (for lateral → main)
    parent_line_id UUID REFERENCES tile_lines(id),
    connection_station DECIMAL(10,2), -- station on parent
    
    -- Profile data (detailed elevation profile)
    profile_data JSONB,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_tile_lines_design ON tile_lines(design_id);
CREATE INDEX idx_tile_lines_geom ON tile_lines USING GIST(geometry);
CREATE INDEX idx_tile_lines_parent ON tile_lines(parent_line_id);
CREATE INDEX idx_tile_lines_type ON tile_lines(line_type);

-- Structures (inlets, outlets, junctions)
CREATE TABLE structures (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    design_id UUID REFERENCES designs(id) ON DELETE CASCADE,
    
    -- Location
    location GEOGRAPHY(POINTZ, 4326) NOT NULL,
    
    -- Structure type
    structure_type VARCHAR(50) NOT NULL, -- outlet, surface_inlet, junction, riser, control
    
    -- Specifications
    size VARCHAR(50), -- e.g., "12-inch", "4x4 box"
    material VARCHAR(50),
    specifications JSONB,
    
    -- Connected lines
    connected_lines UUID[], -- Array of tile_line IDs
    
    -- Elevations
    rim_elevation DECIMAL(10,4),
    invert_elevation DECIMAL(10,4),
    
    notes TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_structures_design ON structures(design_id);
CREATE INDEX idx_structures_location ON structures USING GIST(location);
CREATE INDEX idx_structures_type ON structures(structure_type);

-- Design obstacles and exclusions
CREATE TABLE design_constraints (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    design_id UUID REFERENCES designs(id) ON DELETE CASCADE,
    
    -- Geometry (point, line, or polygon)
    geometry GEOGRAPHY(GEOMETRY, 4326) NOT NULL,
    
    -- Constraint type
    constraint_type VARCHAR(50) NOT NULL, -- obstacle, exclusion_zone, utility, wetland
    
    -- Buffer distance
    buffer_distance DECIMAL(6,2), -- feet
    
    description TEXT,
    attributes JSONB,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_constraints_design ON design_constraints(design_id);
CREATE INDEX idx_constraints_geom ON design_constraints USING GIST(geometry);
```

### As-Built Records

```sql
-- As-built surveys
CREATE TABLE as_built_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    design_id UUID REFERENCES designs(id) ON DELETE CASCADE,
    tile_line_id UUID REFERENCES tile_lines(id),
    
    -- Actual installed geometry
    geometry GEOGRAPHY(LINESTRINGZ, 4326) NOT NULL,
    
    -- Installation details
    pipe_size_actual DECIMAL(6,2),
    pipe_material_actual VARCHAR(50),
    install_date DATE,
    installer VARCHAR(255),
    crew_notes TEXT,
    
    -- Profile comparison
    profile_data JSONB,
    
    -- Quality metrics
    grade_variance DECIMAL(6,4),
    position_variance DECIMAL(6,2),
    
    -- Photos/attachments
    attachments JSONB,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_asbuilt_design ON as_built_records(design_id);
CREATE INDEX idx_asbuilt_line ON as_built_records(tile_line_id);
```

### Maintenance

```sql
-- Maintenance records
CREATE TABLE maintenance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_id UUID REFERENCES fields(id) ON DELETE CASCADE,
    
    -- Location (can be point or along a line)
    location GEOGRAPHY(GEOMETRY, 4326),
    tile_line_id UUID REFERENCES tile_lines(id),
    
    -- Maintenance details
    maintenance_date DATE NOT NULL,
    maintenance_type VARCHAR(50), -- inspection, cleaning, repair, camera
    performed_by VARCHAR(255),
    
    -- Findings
    condition VARCHAR(50), -- good, fair, poor, failed
    findings TEXT,
    recommendations TEXT,
    
    -- Attachments (photos, video links)
    attachments JSONB,
    
    -- Follow-up
    follow_up_required BOOLEAN DEFAULT FALSE,
    follow_up_date DATE,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_maintenance_field ON maintenance_records(field_id);
CREATE INDEX idx_maintenance_date ON maintenance_records(maintenance_date);
```

### Material & Pricing

```sql
-- Material catalog
CREATE TABLE materials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id), -- NULL for global catalog
    
    category VARCHAR(50), -- pipe, fitting, structure, filter
    material_type VARCHAR(100),
    
    -- Specifications
    name VARCHAR(255) NOT NULL,
    manufacturer VARCHAR(255),
    part_number VARCHAR(100),
    size VARCHAR(50),
    unit VARCHAR(20), -- ft, each, sqft
    
    -- Technical specs
    specifications JSONB,
    
    -- Pricing
    unit_cost DECIMAL(10,2),
    cost_effective_date DATE,
    
    -- Active status
    is_active BOOLEAN DEFAULT TRUE,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_materials_org ON materials(organization_id);
CREATE INDEX idx_materials_category ON materials(category);

-- Labor rates
CREATE TABLE labor_rates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    organization_id UUID REFERENCES organizations(id) ON DELETE CASCADE,
    
    task_type VARCHAR(100), -- trenching, pipe_install, structure_install, survey
    description TEXT,
    
    unit VARCHAR(20), -- hour, ft, each
    rate DECIMAL(10,2),
    
    effective_date DATE,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_labor_org ON labor_rates(organization_id);
```

### Audit & History

```sql
-- Audit log
CREATE TABLE audit_log (
    id BIGSERIAL PRIMARY KEY,
    
    -- What changed
    table_name VARCHAR(100) NOT NULL,
    record_id UUID NOT NULL,
    action VARCHAR(20) NOT NULL, -- INSERT, UPDATE, DELETE
    
    -- Change details
    old_data JSONB,
    new_data JSONB,
    changed_fields TEXT[],
    
    -- Who/when
    user_id UUID REFERENCES users(id),
    ip_address INET,
    user_agent TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_audit_table ON audit_log(table_name, record_id);
CREATE INDEX idx_audit_user ON audit_log(user_id);
CREATE INDEX idx_audit_time ON audit_log(created_at);

-- Design history (for version control)
CREATE TABLE design_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    design_id UUID REFERENCES designs(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    
    -- Snapshot of design at this version
    design_data JSONB NOT NULL,
    
    -- Change description
    change_description TEXT,
    
    created_at TIMESTAMPTZ DEFAULT NOW(),
    created_by UUID REFERENCES users(id)
);

CREATE INDEX idx_design_history_design ON design_history(design_id);
```

---

## Functions & Triggers

### Audit Trigger
```sql
CREATE OR REPLACE FUNCTION audit_trigger_func()
RETURNS TRIGGER AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        INSERT INTO audit_log (table_name, record_id, action, new_data)
        VALUES (TG_TABLE_NAME, NEW.id, 'INSERT', to_jsonb(NEW));
        RETURN NEW;
    ELSIF TG_OP = 'UPDATE' THEN
        INSERT INTO audit_log (table_name, record_id, action, old_data, new_data)
        VALUES (TG_TABLE_NAME, NEW.id, 'UPDATE', to_jsonb(OLD), to_jsonb(NEW));
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        INSERT INTO audit_log (table_name, record_id, action, old_data)
        VALUES (TG_TABLE_NAME, OLD.id, 'DELETE', to_jsonb(OLD));
        RETURN OLD;
    END IF;
END;
$$ LANGUAGE plpgsql;

-- Apply to key tables
CREATE TRIGGER audit_designs AFTER INSERT OR UPDATE OR DELETE ON designs
    FOR EACH ROW EXECUTE FUNCTION audit_trigger_func();
```

### Updated Timestamp Trigger
```sql
CREATE OR REPLACE FUNCTION update_timestamp()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Apply to all tables with updated_at
CREATE TRIGGER update_designs_timestamp BEFORE UPDATE ON designs
    FOR EACH ROW EXECUTE FUNCTION update_timestamp();
```

### Spatial Functions
```sql
-- Calculate line length in feet
CREATE OR REPLACE FUNCTION line_length_feet(geom GEOGRAPHY)
RETURNS DECIMAL AS $$
BEGIN
    RETURN ST_Length(geom) * 3.28084; -- meters to feet
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Calculate area in acres
CREATE OR REPLACE FUNCTION area_acres(geom GEOGRAPHY)
RETURNS DECIMAL AS $$
BEGIN
    RETURN ST_Area(geom) / 4046.86; -- sq meters to acres
END;
$$ LANGUAGE plpgsql IMMUTABLE;
```

---

## Row Level Security

```sql
-- Enable RLS on key tables
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE farms ENABLE ROW LEVEL SECURITY;
ALTER TABLE fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE designs ENABLE ROW LEVEL SECURITY;

-- Policy: Users can only see their organization's data
CREATE POLICY org_isolation_clients ON clients
    FOR ALL
    USING (organization_id = current_setting('app.current_org_id')::UUID);

CREATE POLICY org_isolation_farms ON farms
    FOR ALL
    USING (client_id IN (
        SELECT id FROM clients 
        WHERE organization_id = current_setting('app.current_org_id')::UUID
    ));
```

---

## Indexes for Common Queries

```sql
-- Full-text search on client/farm/field names
CREATE INDEX idx_clients_search ON clients USING GIN(to_tsvector('english', name || ' ' || COALESCE(contact_name, '')));
CREATE INDEX idx_farms_search ON farms USING GIN(to_tsvector('english', name));
CREATE INDEX idx_fields_search ON fields USING GIN(to_tsvector('english', name || ' ' || COALESCE(legal_description, '')));

-- Dashboard queries
CREATE INDEX idx_designs_recent ON designs(organization_id, updated_at DESC) 
    WHERE status != 'archived';

-- Map queries (find designs/fields in viewport)
CREATE INDEX idx_fields_bbox ON fields USING GIST(boundary);
CREATE INDEX idx_tile_lines_bbox ON tile_lines USING GIST(geometry);
```

---

## Sample Queries

### Get all designs for a field with summary
```sql
SELECT 
    d.id,
    d.name,
    d.status,
    d.summary,
    d.cost_estimate,
    COUNT(DISTINCT tl.id) FILTER (WHERE tl.line_type = 'main') as main_count,
    COUNT(DISTINCT tl.id) FILTER (WHERE tl.line_type = 'lateral') as lateral_count,
    SUM(tl.length) as total_length,
    COUNT(DISTINCT s.id) as structure_count
FROM designs d
LEFT JOIN tile_lines tl ON tl.design_id = d.id
LEFT JOIN structures s ON s.design_id = d.id
WHERE d.field_id = $1
GROUP BY d.id
ORDER BY d.updated_at DESC;
```

### Find fields within map bounds
```sql
SELECT 
    f.id,
    f.name,
    f.acres,
    f.drainage_status,
    ST_AsGeoJSON(f.boundary) as geojson
FROM fields f
JOIN farms fa ON f.farm_id = fa.id
JOIN clients c ON fa.client_id = c.id
WHERE c.organization_id = $1
AND ST_Intersects(
    f.boundary,
    ST_MakeEnvelope($2, $3, $4, $5, 4326)::GEOGRAPHY
);
```
