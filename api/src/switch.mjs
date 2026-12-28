// Lives in the TEST stack. Turns the test site's CloudFront distribution on or off.
// The live site may call this and nothing else in the test stack.
import { CloudFrontClient, GetDistributionConfigCommand, UpdateDistributionCommand } from '@aws-sdk/client-cloudfront';
const cf = new CloudFrontClient({}); const Id = process.env.DISTRIBUTION_ID;

export const handler = async ({ set } = {}) => {
  const { DistributionConfig, ETag } = await cf.send(new GetDistributionConfigCommand({ Id }));
  if (typeof set === 'boolean' && set !== DistributionConfig.Enabled) {
    await cf.send(new UpdateDistributionCommand({ Id, IfMatch: ETag, DistributionConfig: { ...DistributionConfig, Enabled: set } }));
    return { on: set };
  }
  return { on: DistributionConfig.Enabled };
};
