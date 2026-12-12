export interface AwsSubnetSpec {
  az: 'A' | 'B'
  tier: 'public' | 'web' | 'app' | 'db'
  cidr: string
  label: string
  infraLabel: string
}

export const AWS_TOPOLOGY_SPEC = {
  vpcCidr: '192.168.0.0/16',
  title: 'Three-tier AWS Architecture',
  subtitle: 'Multi-AZ segmented VPC, dual Application Load Balancers, Auto Scaling EC2 tiers, and isolated RDS MySQL',
  repoUrl:
    'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation',
  sourceRef:
    'README.md & web-tier-user-data.txt (commit cd9af31)',
  sourceUrl:
    'https://github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS-with-Full-CI-CD-Automation/blob/cd9af31fed647460a76e28ce7a2f5fb79549de29/README.md#-networking-design',
  subnets: [
    { az: 'A', tier: 'public', cidr: '192.168.1.0/24', label: 'PUBLIC SUBNET', infraLabel: 'PUBLIC · 192.168.1.0/24 · NAT GW-A' },
    { az: 'B', tier: 'public', cidr: '192.168.2.0/24', label: 'PUBLIC SUBNET', infraLabel: 'PUBLIC · 192.168.2.0/24 · NAT GW-B' },
    { az: 'A', tier: 'web', cidr: '192.168.3.0/24', label: 'WEB TIER · PRIVATE', infraLabel: 'WEB · 192.168.3.0/24 · ASG (1–4)' },
    { az: 'B', tier: 'web', cidr: '192.168.4.0/24', label: 'WEB TIER · PRIVATE', infraLabel: 'WEB · 192.168.4.0/24 · ASG (1–4)' },
    { az: 'A', tier: 'app', cidr: '192.168.5.0/24', label: 'APP TIER · PRIVATE', infraLabel: 'APP · 192.168.5.0/24 · :3200' },
    { az: 'B', tier: 'app', cidr: '192.168.6.0/24', label: 'APP TIER · PRIVATE', infraLabel: 'APP · 192.168.6.0/24 · :3200' },
    { az: 'A', tier: 'db', cidr: '192.168.7.0/24', label: 'ISOLATED DB SUBNET', infraLabel: 'ISOLATED · 192.168.7.0/24 · No IGW/NAT' },
    { az: 'B', tier: 'db', cidr: '192.168.8.0/24', label: 'ISOLATED DB SUBNET', infraLabel: 'ISOLATED · 192.168.8.0/24 · No IGW/NAT' },
  ] satisfies AwsSubnetSpec[],
  supportingServices: [
    { name: 'AWS CI/CD', lines: ['CodePipeline', 'CodeBuild (Node 20)', 'Private S3 Artifacts', 'CodeDeploy Agent'] },
    { name: 'SSM Parameter Store', lines: ['/nodeapp/db/*', 'Resolved in CodeBuild', 'No committed .env'] },
    { name: 'CloudWatch Logs', lines: ['NGINX + App Logs', 'EC2 Log Agent'] },
    { name: 'SG Chaining', lines: ['Ext ALB → Web', '→ Int ALB → App', '→ RDS :3306'] },
  ],
  legend: [
    { kind: 'traffic', label: 'Primary request path (Internet → External ALB → Web → Internal ALB → App → RDS)' },
    { kind: 'public', label: 'Public edge subnet (Internet Gateway route)' },
    { kind: 'private', label: 'Private compute subnet (dashed boundary, no direct ingress)' },
    { kind: 'isolated', label: 'Isolated database boundary (double frame + hatch, no IGW or NAT route)' },
  ],
} as const
