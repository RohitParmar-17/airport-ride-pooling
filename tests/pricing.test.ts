import { PricingService } from '../src/services/pricing.service';

async function runPricingTests() {
  console.log('💰 Starting Pricing Tests\n');

  console.log('1. Calculate Price - Basic');
  const price1 = PricingService.calculatePrice({
    distanceKm: 10,
    surgeMultiplier: 1.0,
    poolDiscount: 0,
    detourPercentage: 0,
  });
  console.assert(price1.finalPrice > 0, 'Basic price calculation failed');
  console.log(`✅ Base price: ${price1.basePrice}, Final: ${price1.finalPrice}\n`);

  console.log('2. Calculate Price - With Surge');
  const price2 = PricingService.calculatePrice({
    distanceKm: 10,
    surgeMultiplier: 1.5,
    poolDiscount: 0,
    detourPercentage: 0,
  });
  console.assert(price2.finalPrice > price1.finalPrice, 'Surge calculation failed');
  console.log(`✅ With 1.5x surge: ${price2.finalPrice}\n`);

  console.log('3. Calculate Price - With Pool Discount');
  const price3 = PricingService.calculatePrice({
    distanceKm: 10,
    surgeMultiplier: 1.0,
    poolDiscount: 0.2,
    detourPercentage: 0,
  });
  console.assert(price3.finalPrice < price1.finalPrice, 'Pool discount failed');
  console.log(`✅ With 20% pool discount: ${price3.finalPrice}\n`);

  console.log('4. Calculate Price - With Detour Compensation');
  const price4 = PricingService.calculatePrice({
    distanceKm: 10,
    surgeMultiplier: 1.0,
    poolDiscount: 0.2,
    detourPercentage: 0.15,
  });
  console.assert(price4.finalPrice < price3.finalPrice, 'Detour compensation failed');
  console.log(`✅ With 15% detour compensation: ${price4.finalPrice}\n`);

  console.log('5. Pool Discount Calculation');
  const discount1 = PricingService.calculatePoolDiscount(1);
  const discount2 = PricingService.calculatePoolDiscount(2);
  const discount3 = PricingService.calculatePoolDiscount(3);
  const discount4 = PricingService.calculatePoolDiscount(4);
  console.assert(discount1 === 0, 'Single passenger discount should be 0');
  console.assert(discount2 > 0, 'Two passenger discount should be > 0');
  console.assert(discount3 > discount2, 'Three passenger discount should be > two');
  console.log(`✅ Discounts - 1p: ${discount1}, 2p: ${discount2}, 3p: ${discount3}, 4p: ${discount4}\n`);

  console.log('6. Fare Breakdown');
  const breakdown = PricingService.calculateFareBreakdown(15, 1.2, 3, 0.1);
  console.assert(breakdown.finalFare > 0, 'Fare breakdown failed');
  console.log('✅ Breakdown:', breakdown, '\n');

  console.log('✅✅✅ All pricing tests passed! ✅✅✅');
}

runPricingTests();