import { pool } from '../config/database';
import { v4 as uuidv4 } from 'uuid';

const MUMBAI_AIRPORT = { lat: 19.0896, lng: 72.8656 };

const destinations = [
  { name: 'Bandra Kurla Complex', lat: 19.0660, lng: 72.8690 },
  { name: 'Andheri East', lat: 19.1136, lng: 72.8697 },
  { name: 'Powai', lat: 19.1176, lng: 72.9060 },
  { name: 'Lower Parel', lat: 18.9932, lng: 72.8312 },
  { name: 'Nariman Point', lat: 18.9256, lng: 72.8242 },
  { name: 'Juhu', lat: 19.0883, lng: 72.8261 },
  { name: 'Goregaon', lat: 19.1663, lng: 72.8526 },
  { name: 'Thane', lat: 19.2183, lng: 72.9781 },
  { name: 'Vashi', lat: 19.0771, lng: 72.9986 },
  { name: 'Worli', lat: 19.0176, lng: 72.8152 },
];

const driverNames = [
  'Raj Kumar', 'Amit Sharma', 'Vijay Singh', 'Suresh Patil', 'Manoj Gupta',
  'Ravi Verma', 'Sanjay Yadav', 'Prakash Joshi', 'Deepak Mishra', 'Anil Kapoor',
  'Ramesh Iyer', 'Ganesh Nair', 'Harish Menon', 'Kiran Desai', 'Nitin Pawar',
];

const passengerNames = [
  'Priya Sharma', 'Rahul Mehta', 'Sneha Patel', 'Arjun Reddy', 'Kavita Singh',
  'Rohan Gupta', 'Ananya Iyer', 'Vikram Malhotra', 'Neha Kapoor', 'Aditya Rao',
  'Pooja Verma', 'Karthik Nair', 'Divya Menon', 'Siddharth Jain', 'Meera Deshmukh',
  'Abhishek Tiwari', 'Ritu Agarwal', 'Nikhil Bose', 'Shreya Chatterjee', 'Varun Saxena',
];

function randomOffset(base: number, range: number): number {
  return base + (Math.random() - 0.5) * range;
}

function generatePhone(): string {
  return '9' + Math.floor(100000000 + Math.random() * 900000000).toString();
}

function generateLicensePlate(): string {
  const states = ['MH', 'KA', 'DL', 'GJ', 'TN'];
  const state = states[Math.floor(Math.random() * states.length)];
  const district = Math.floor(10 + Math.random() * 90);
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const letter1 = letters[Math.floor(Math.random() * 26)];
  const letter2 = letters[Math.floor(Math.random() * 26)];
  const number = Math.floor(1000 + Math.random() * 9000);
  return `${state}${district}${letter1}${letter2}${number}`;
}

async function seed() {
  const client = await pool.connect();
  
  try {
    await client.query('BEGIN');

    console.log('Clearing existing data...');
    await client.query('DELETE FROM cancellations');
    await client.query('DELETE FROM pricing_logs');
    await client.query('DELETE FROM pool_members');
    await client.query('DELETE FROM pool_groups');
    await client.query('DELETE FROM ride_requests');
    await client.query('DELETE FROM cabs');
    await client.query('DELETE FROM passengers');

    console.log('Creating passengers...');
    const passengerIds: string[] = [];
    for (const name of passengerNames) {
      const result = await client.query(
        `INSERT INTO passengers (name, phone, email) VALUES ($1, $2, $3) RETURNING id`,
        [name, generatePhone(), `${name.toLowerCase().replace(' ', '.')}@example.com`]
      );
      passengerIds.push(result.rows[0].id);
    }
    console.log(`Created ${passengerIds.length} passengers`);

    console.log('Creating cabs...');
    const cabIds: string[] = [];
    for (let i = 0; i < driverNames.length; i++) {
      const lat = randomOffset(MUMBAI_AIRPORT.lat, 0.02);
      const lng = randomOffset(MUMBAI_AIRPORT.lng, 0.02);
      const seats = Math.random() > 0.3 ? 4 : 6;
      const luggage = seats === 4 ? 6 : 8;
      
      const result = await client.query(
        `INSERT INTO cabs (driver_name, driver_phone, license_plate, current_lat, current_lng, total_seats, available_seats, luggage_capacity, available_luggage_space, status)
         VALUES ($1, $2, $3, $4, $5, $6, $6, $7, $7, 'available') RETURNING id`,
        [driverNames[i], generatePhone(), generateLicensePlate(), lat, lng, seats, luggage]
      );
      cabIds.push(result.rows[0].id);
    }
    console.log(`Created ${cabIds.length} cabs`);

    console.log('Creating ride requests...');
    const requestIds: string[] = [];
    for (let i = 0; i < 30; i++) {
      const passengerId = passengerIds[Math.floor(Math.random() * passengerIds.length)];
      const destination = destinations[Math.floor(Math.random() * destinations.length)];
      
      const isFromAirport = Math.random() > 0.3;
      
      let pickupLat, pickupLng, dropoffLat, dropoffLng, pickupAddress, dropoffAddress;
      
      if (isFromAirport) {
        pickupLat = randomOffset(MUMBAI_AIRPORT.lat, 0.005);
        pickupLng = randomOffset(MUMBAI_AIRPORT.lng, 0.005);
        pickupAddress = 'Mumbai Airport';
        dropoffLat = randomOffset(destination.lat, 0.01);
        dropoffLng = randomOffset(destination.lng, 0.01);
        dropoffAddress = destination.name;
      } else {
        pickupLat = randomOffset(destination.lat, 0.01);
        pickupLng = randomOffset(destination.lng, 0.01);
        pickupAddress = destination.name;
        dropoffLat = randomOffset(MUMBAI_AIRPORT.lat, 0.005);
        dropoffLng = randomOffset(MUMBAI_AIRPORT.lng, 0.005);
        dropoffAddress = 'Mumbai Airport';
      }

      const passengerCount = Math.random() > 0.7 ? 2 : 1;
      const luggageCount = Math.floor(1 + Math.random() * 3);
      const maxDetour = 0.2 + Math.random() * 0.2;

      const result = await client.query(
        `INSERT INTO ride_requests (passenger_id, pickup_lat, pickup_lng, pickup_address, dropoff_lat, dropoff_lng, dropoff_address, passenger_count, luggage_count, max_detour_tolerance, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'pending') RETURNING id`,
        [passengerId, pickupLat, pickupLng, pickupAddress, dropoffLat, dropoffLng, dropoffAddress, passengerCount, luggageCount, maxDetour]
      );
      requestIds.push(result.rows[0].id);
    }
    console.log(`Created ${requestIds.length} ride requests`);

    await client.query('COMMIT');
    console.log('Seed completed successfully!');

    console.log('\n--- Sample Data ---');
    console.log(`Passengers: ${passengerIds.length}`);
    console.log(`Cabs: ${cabIds.length}`);
    console.log(`Ride Requests: ${requestIds.length}`);
    console.log('\nSample Passenger ID:', passengerIds[0]);
    console.log('Sample Cab ID:', cabIds[0]);
    console.log('Sample Request ID:', requestIds[0]);

  } catch (error) {
    await client.query('ROLLBACK');
    console.error('Seed failed:', error);
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seed();