export const healthyRelease = 'v41';
export const badDeployRelease = 'v42-bad-deploy';
export const slowUpstreamRelease = 'v42-slow-upstream';
export const rateLimitRelease = 'v42-rate-limit';

export const releases = [
  healthyRelease,
  badDeployRelease,
  slowUpstreamRelease,
  rateLimitRelease,
] as const;

export type Release = (typeof releases)[number];

export const faults = ['bad-deploy', 'slow-upstream', 'rate-limit'] as const;

export type Fault = (typeof faults)[number];

const releaseByFault = {
  'bad-deploy': badDeployRelease,
  'slow-upstream': slowUpstreamRelease,
  'rate-limit': rateLimitRelease,
} as const satisfies Record<Fault, Release>;

export function releaseForFault(fault: Fault): Release {
  return releaseByFault[fault];
}
