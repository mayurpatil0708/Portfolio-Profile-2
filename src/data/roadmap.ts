export interface RoadmapTopic {
  id: string
  title: string
  status: 'Planned Exploration'
  focusArea: string
  technologies: string[]
  learningGoal: string
  targetOutcome: string
}

export const ROADMAP_STATUS_LABEL = 'Planned Exploration / Roadmap' as const

export const ROADMAP_DISCLAIMER =
  'Future engineering topics planned for exploration and hands-on study. These entries are not published projects or production deployments.'

export const ROADMAP_ITEMS: readonly RoadmapTopic[] = [
  {
    id: 'roadmap-observability',
    title: 'Centralized observability with Prometheus, Grafana, Loki, OpenTelemetry',
    status: 'Planned Exploration',
    focusArea: 'Metrics, logs & distributed tracing',
    technologies: ['Prometheus', 'Grafana', 'Loki', 'OpenTelemetry'],
    learningGoal:
      'Correlate metrics, structured container logs, and request traces across microservices in one unified observability pipeline instead of isolated EC2 dashboards.',
    targetOutcome:
      'Reference compose/Kubernetes telemetry stack with trace-to-log exemplars and Alertmanager routing rules.',
  },
  {
    id: 'roadmap-iac-automation',
    title: 'Terraform and Ansible automation',
    status: 'Planned Exploration',
    focusArea: 'Infrastructure & host configuration',
    technologies: ['Terraform', 'Ansible', 'Dynamic Inventory', 'Linux'],
    learningGoal:
      'Combine Terraform cloud resource provisioning with idempotent Ansible playbooks and dynamic inventories for post-provision OS hardening and service configuration.',
    targetOutcome:
      'Repeatable multi-host provisioning workflow separating immutable VPC/EC2 creation from repeatable Linux configuration roles.',
  },
  {
    id: 'roadmap-aws-dr',
    title: 'AWS disaster recovery patterns',
    status: 'Planned Exploration',
    focusArea: 'Resilience, RPO & RTO',
    technologies: ['AWS Backup', 'Multi-Region S3', 'RDS Snapshots', 'Route 53'],
    learningGoal:
      'Compare Backup & Restore, Pilot Light, and Warm Standby patterns across VPC networking, RDS snapshot replication, and DNS failover exercises.',
    targetOutcome:
      'Documented failover runbook measuring realistic RPO/RTO trade-offs and idle standby cost.',
  },
  {
    id: 'roadmap-serverless-events',
    title: 'Serverless event-driven application with API Gateway, Lambda, SQS, DynamoDB',
    status: 'Planned Exploration',
    focusArea: 'Asynchronous event processing',
    technologies: ['API Gateway', 'AWS Lambda', 'Amazon SQS', 'DynamoDB'],
    learningGoal:
      'Decouple HTTP ingestion from asynchronous workers using SQS queues, dead-letter queues (DLQs), idempotent Lambda consumers, and DynamoDB single-table patterns.',
    targetOutcome:
      'IaC-defined serverless pipeline demonstrating backpressure handling, DLQ replay, and least-privilege per-function IAM roles.',
  },
] as const
