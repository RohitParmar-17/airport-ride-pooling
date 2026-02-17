CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

CREATE TYPE request_status AS ENUM ('pending', 'matched', 'in_progress', 'completed', 'cancelled');
CREATE TYPE cab_status AS ENUM ('available', 'en_route', 'busy', 'offline');
CREATE TYPE pool_status AS ENUM ('forming', 'confirmed', 'in_progress', 'completed', 'cancelled');

CREATE TABLE passengers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL,
    phone VARCHAR(20) UNIQUE NOT NULL,
    email VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cabs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    driver_name VARCHAR(100) NOT NULL,
    driver_phone VARCHAR(20) UNIQUE NOT NULL,
    license_plate VARCHAR(20) UNIQUE NOT NULL,
    current_location GEOGRAPHY(POINT, 4326),
    current_lat DECIMAL(10, 8),
    current_lng DECIMAL(11, 8),
    total_seats INT DEFAULT 4,
    available_seats INT DEFAULT 4,
    luggage_capacity INT DEFAULT 6,
    available_luggage_space INT DEFAULT 6,
    status cab_status DEFAULT 'offline',
    geohash VARCHAR(12),
    version INT DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE ride_requests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    passenger_id UUID NOT NULL REFERENCES passengers(id),
    pickup_location GEOGRAPHY(POINT, 4326),
    pickup_lat DECIMAL(10, 8) NOT NULL,
    pickup_lng DECIMAL(11, 8) NOT NULL,
    pickup_address VARCHAR(255),
    dropoff_location GEOGRAPHY(POINT, 4326),
    dropoff_lat DECIMAL(10, 8) NOT NULL,
    dropoff_lng DECIMAL(11, 8) NOT NULL,
    dropoff_address VARCHAR(255),
    passenger_count INT DEFAULT 1,
    luggage_count INT DEFAULT 1,
    max_detour_tolerance DECIMAL(3, 2) DEFAULT 0.30,
    direct_distance_km DECIMAL(10, 2),
    status request_status DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    matched_at TIMESTAMP,
    completed_at TIMESTAMP,
    cancelled_at TIMESTAMP,
    version INT DEFAULT 1
);

CREATE TABLE pool_groups (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    cab_id UUID REFERENCES cabs(id),
    total_passengers INT DEFAULT 0,
    total_luggage INT DEFAULT 0,
    total_distance_km DECIMAL(10, 2),
    optimized_route JSONB,
    status pool_status DEFAULT 'forming',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    confirmed_at TIMESTAMP,
    completed_at TIMESTAMP,
    version INT DEFAULT 1
);

CREATE TABLE pool_members (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pool_group_id UUID NOT NULL REFERENCES pool_groups(id) ON DELETE CASCADE,
    ride_request_id UUID NOT NULL REFERENCES ride_requests(id),
    pickup_order INT,
    dropoff_order INT,
    estimated_pickup_time TIMESTAMP,
    estimated_dropoff_time TIMESTAMP,
    actual_distance_km DECIMAL(10, 2),
    detour_percentage DECIMAL(5, 2),
    base_price DECIMAL(10, 2),
    surge_multiplier DECIMAL(3, 2) DEFAULT 1.00,
    pool_discount DECIMAL(3, 2),
    final_price DECIMAL(10, 2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(pool_group_id, ride_request_id)
);

CREATE TABLE pricing_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ride_request_id UUID REFERENCES ride_requests(id),
    pool_group_id UUID REFERENCES pool_groups(id),
    base_price DECIMAL(10, 2),
    distance_km DECIMAL(10, 2),
    surge_multiplier DECIMAL(3, 2),
    pool_discount DECIMAL(3, 2),
    detour_compensation DECIMAL(3, 2),
    final_price DECIMAL(10, 2),
    demand_count INT,
    supply_count INT,
    calculated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE cancellations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ride_request_id UUID NOT NULL REFERENCES ride_requests(id),
    pool_group_id UUID REFERENCES pool_groups(id),
    reason VARCHAR(255),
    cancelled_by VARCHAR(20),
    refund_amount DECIMAL(10, 2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_cabs_location ON cabs USING GIST(current_location);
CREATE INDEX idx_cabs_status ON cabs(status) WHERE status = 'available';
CREATE INDEX idx_cabs_geohash ON cabs(geohash);

CREATE INDEX idx_requests_status ON ride_requests(status);
CREATE INDEX idx_requests_pending ON ride_requests(status, created_at) WHERE status = 'pending';
CREATE INDEX idx_requests_pickup ON ride_requests USING GIST(pickup_location);
CREATE INDEX idx_requests_passenger ON ride_requests(passenger_id);

CREATE INDEX idx_pool_groups_status ON pool_groups(status);
CREATE INDEX idx_pool_groups_cab ON pool_groups(cab_id);

CREATE INDEX idx_pool_members_pool ON pool_members(pool_group_id);
CREATE INDEX idx_pool_members_request ON pool_members(ride_request_id);

CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_passengers_updated_at
    BEFORE UPDATE ON passengers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE TRIGGER trigger_cabs_updated_at
    BEFORE UPDATE ON cabs
    FOR EACH ROW EXECUTE FUNCTION update_updated_at();

CREATE OR REPLACE FUNCTION set_location_point()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.pickup_lat IS NOT NULL AND NEW.pickup_lng IS NOT NULL THEN
        NEW.pickup_location = ST_SetSRID(ST_MakePoint(NEW.pickup_lng, NEW.pickup_lat), 4326)::geography;
    END IF;
    IF NEW.dropoff_lat IS NOT NULL AND NEW.dropoff_lng IS NOT NULL THEN
        NEW.dropoff_location = ST_SetSRID(ST_MakePoint(NEW.dropoff_lng, NEW.dropoff_lat), 4326)::geography;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_request_location
    BEFORE INSERT OR UPDATE ON ride_requests
    FOR EACH ROW EXECUTE FUNCTION set_location_point();

CREATE OR REPLACE FUNCTION set_cab_location()
RETURNS TRIGGER AS $$
BEGIN
    IF NEW.current_lat IS NOT NULL AND NEW.current_lng IS NOT NULL THEN
        NEW.current_location = ST_SetSRID(ST_MakePoint(NEW.current_lng, NEW.current_lat), 4326)::geography;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_cab_location
    BEFORE INSERT OR UPDATE ON cabs
    FOR EACH ROW EXECUTE FUNCTION set_cab_location();