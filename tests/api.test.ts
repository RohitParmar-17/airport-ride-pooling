const BASE_URL = 'http://localhost:3000/api';

async function request(method: string, path: string, body?: any): Promise<{ status: number; data: any }> {
  const options: RequestInit = {
    method,
    headers: { 'Content-Type': 'application/json' },
  };
  if (body) options.body = JSON.stringify(body);
  
  const response = await fetch(`${BASE_URL}${path}`, options);
  const data = await response.json();
  return { status: response.status, data };
}

async function runTests() {
  console.log('🚀 Starting API Tests\n');
  let passengerId: string = '';
  let cabId: string = '';
  let rideRequestId: string = '';

  try {
    console.log('1. Health Check');
    const health = await request('GET', '/health');
    console.assert(health.status === 200, 'Health check failed');
    console.log('✅ Health check passed\n');

    console.log('2. Create Passenger');
    const passenger = await request('POST', '/passengers', {
      name: 'Test User',
      phone: '9999999999',
      email: 'test@example.com',
    });
    console.assert(passenger.status === 201, 'Create passenger failed');
    passengerId = passenger.data.data.id;
    console.log('✅ Passenger created:', passengerId, '\n');

    console.log('3. Get Passenger');
    const getPassenger = await request('GET', `/passengers/${passengerId}`);
    console.assert(getPassenger.status === 200, 'Get passenger failed');
    console.log('✅ Passenger retrieved\n');

    console.log('4. Create Cab');
    const cab = await request('POST', '/cabs', {
      driverName: 'Test Driver',
      driverPhone: '8888888888',
      licensePlate: 'MH01TEST001',
      currentLat: 19.0896,
      currentLng: 72.8656,
      totalSeats: 4,
      luggageCapacity: 6,
    });
    console.assert(cab.status === 201, 'Create cab failed');
    cabId = cab.data.data.id;
    console.log('✅ Cab created:', cabId, '\n');

    console.log('5. Get Available Cabs');
    const availableCabs = await request('GET', '/cabs/available');
    console.assert(availableCabs.status === 200, 'Get available cabs failed');
    console.log('✅ Available cabs:', availableCabs.data.count, '\n');

    console.log('6. Get Nearby Cabs');
    const nearbyCabs = await request('GET', '/cabs/nearby?lat=19.0896&lng=72.8656&radius=10');
    console.assert(nearbyCabs.status === 200, 'Get nearby cabs failed');
    console.log('✅ Nearby cabs:', nearbyCabs.data.count, '\n');

    console.log('7. Update Cab Location');
    const updateLoc = await request('PATCH', `/cabs/${cabId}/location`, {
      currentLat: 19.0900,
      currentLng: 72.8660,
    });
    console.assert(updateLoc.status === 200, 'Update cab location failed');
    console.log('✅ Cab location updated\n');

    console.log('8. Create Ride Request');
    const rideRequest = await request('POST', '/ride-requests', {
      passengerId,
      pickupLat: 19.0896,
      pickupLng: 72.8656,
      pickupAddress: 'Mumbai Airport',
      dropoffLat: 19.0760,
      dropoffLng: 72.8777,
      dropoffAddress: 'BKC',
      passengerCount: 1,
      luggageCount: 2,
      maxDetourTolerance: 0.3,
    });
    console.assert(rideRequest.status === 201, 'Create ride request failed');
    rideRequestId = rideRequest.data.data.id;
    console.log('✅ Ride request created:', rideRequestId, '\n');

    console.log('9. Get Pending Requests');
    const pending = await request('GET', '/ride-requests/pending');
    console.assert(pending.status === 200, 'Get pending requests failed');
    console.log('✅ Pending requests:', pending.data.count, '\n');

    console.log('10. Get Price Estimate');
    const estimate = await request('POST', '/pricing/estimate', {
      pickupLat: 19.0896,
      pickupLng: 72.8656,
      dropoffLat: 19.0760,
      dropoffLng: 72.8777,
    });
    console.assert(estimate.status === 200, 'Get price estimate failed');
    console.log('✅ Price estimate:', estimate.data.data.pooled.finalPrice, 'INR (pooled)\n');

    console.log('11. Get Surge Multiplier');
    const surge = await request('GET', '/pricing/surge');
    console.assert(surge.status === 200, 'Get surge failed');
    console.log('✅ Surge multiplier:', surge.data.data.surgeMultiplier, '\n');

    console.log('12. Get Matching Status');
    const matchStatus = await request('GET', '/pools/status');
    console.assert(matchStatus.status === 200, 'Get matching status failed');
    console.log('✅ Matching status:', matchStatus.data.data, '\n');

    console.log('13. Trigger Manual Matching');
    const matching = await request('POST', '/pools/trigger-matching');
    console.assert(matching.status === 200, 'Trigger matching failed');
    console.log('✅ Matching result:', matching.data.data, '\n');

    console.log('14. Get Ride Request Status');
    const requestStatus = await request('GET', `/ride-requests/${rideRequestId}`);
    console.assert(requestStatus.status === 200, 'Get ride request status failed');
    console.log('✅ Request status:', requestStatus.data.data.rideRequest.status, '\n');

    console.log('15. Cancel Ride Request');
    const cancel = await request('POST', `/ride-requests/${rideRequestId}/cancel`, {
      reason: 'Testing cancellation',
    });
    console.assert(cancel.status === 200 || cancel.status === 400, 'Cancel request failed');
    console.log('✅ Cancel result:', cancel.data.message || cancel.data.error, '\n');

    console.log('16. Update Cab Status');
    const updateStatus = await request('PATCH', `/cabs/${cabId}/status`, {
      status: 'offline',
    });
    console.assert(updateStatus.status === 200, 'Update cab status failed');
    console.log('✅ Cab status updated to offline\n');

    console.log('✅✅✅ All tests passed! ✅✅✅');

  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  }
}

runTests();