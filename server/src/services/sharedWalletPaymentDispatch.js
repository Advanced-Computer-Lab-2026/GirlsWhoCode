import { ExtraHoursGatewayAttempt } from '../models/ExtraHoursGatewayAttempt.js';
import { req91Disabled } from './req91PaymentRuntime.js';

// Only readiness and wallet payment are extended. Stripe runtime, scope, gateway
// initiation/reconcile and the separately mounted webhook keep their own guards.
export function sharedWalletPaymentDispatch({ wallet, stripe = null, stripeRequestIds = [], stripeScope = 'requests',
  hasGatewayAttempt = requestId => ExtraHoursGatewayAttempt.exists({ requestId }) }) {
  const stripeCall = (method, args) => stripe ? stripe[method](args) : req91Disabled();
  return {
    async get(args) {
      if (stripe && stripeScope === 'all-eligible') {
        const gateway = await stripe.get(args);
        // A durable gateway attempt reserves the method, including UNKNOWN and
        // expired attempts. Paid responses already carry the verified receipt.
        if (gateway.attempt || gateway.settlementStatus !== 'PAYMENT_PENDING' || await hasGatewayAttempt(args.requestId)) return gateway;
        const balance = await wallet.get(args);
        const sameQuote = gateway.requestId === balance.requestId && gateway.amountPiasters === balance.amountPiasters
          && gateway.currency === balance.currency && gateway.paymentChoice === balance.paymentChoice
          && gateway.settlementStatus === balance.settlementStatus;
        return { ...gateway, walletBalancePiasters: balance.walletBalancePiasters,
          walletEnabled: sameQuote && balance.walletEnabled === true };
      }
      if (stripeRequestIds.includes(String(args.requestId)) || await hasGatewayAttempt(args.requestId)) return stripeCall('get', args);
      return wallet.get(args);
    },
    pay(args) {
      return stripeScope !== 'all-eligible' && stripeRequestIds.includes(String(args.requestId)) ? stripeCall('pay', args) : wallet.pay(args);
    },
    initiate: args => stripeCall('initiate', args),
    retry: args => stripeCall('retry', args),
    reconcile: args => stripeCall('reconcile', args),
  };
}
