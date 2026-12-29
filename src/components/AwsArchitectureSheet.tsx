import { ArrowLeft, ArrowUpRight, Download, Printer } from 'lucide-react'
import { AWS_TOPOLOGY_SPEC } from '../data/awsTopology'
import { PROFILE } from '../data/profile'

interface AwsArchitectureSheetProps {
  onBackToCaseStudy: () => void
}

export function AwsArchitectureSheet({ onBackToCaseStudy }: AwsArchitectureSheetProps) {
  const getSubnet = (az: 'A' | 'B', tier: 'public' | 'web' | 'app' | 'db') =>
    AWS_TOPOLOGY_SPEC.subnets.find((s) => s.az === az && s.tier === tier)!

  return (
    <div
      className="sheet-root min-h-screen bg-[#E6E2D8] py-6 text-[#1A1B18] print:min-h-0 print:bg-white print:p-0"
      style={{ colorScheme: 'light' }}
    >
      {/* Screen-only quiet navigation bar (hidden in print & generated PDF) */}
      <div className="atlas-container mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <a
          href="/work/three-tier-aws"
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
            e.preventDefault()
            onBackToCaseStudy()
          }}
          className="inline-flex min-h-[44px] items-center gap-2 py-2 font-sans text-[14px] text-[#1A1B18] underline decoration-[#C8C4B8] underline-offset-4 hover:text-[#C43E22]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Three-tier AWS case study
        </a>

        <div className="flex flex-wrap items-center gap-3">
          <a
            href="/Mayur-Patil-Three-Tier-AWS-Architecture.pdf"
            download="Mayur-Patil-Three-Tier-AWS-Architecture.pdf"
            className="inline-flex min-h-[44px] items-center gap-2 bg-[#1A1B18] px-4 py-2 font-sans text-[13.5px] font-medium text-white hover:bg-[#C43E22]"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            Download A4 PDF
          </a>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[44px] items-center gap-2 border border-[#1A1B18] bg-white px-4 py-2 font-sans text-[13.5px] font-medium text-[#1A1B18] hover:border-[#C43E22] hover:text-[#C43E22]"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            Print sheet
          </button>
        </div>
      </div>

      {/* Single-Page A4 Landscape Sheet (fits A4 & US Letter Landscape cleanly) */}
      <article className="sheet-page mx-auto flex w-full max-w-[1040px] flex-col justify-between border border-[#D0CCC0] bg-white px-7 py-5 shadow-sm print:h-auto print:max-w-none print:border-0 print:px-2 print:py-1 print:shadow-none">
        {/* Header Row */}
        <header className="flex flex-col gap-3 border-b border-[#1A1B18] pb-2.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[#C43E22]">
              Cloud Architecture Sheet · {AWS_TOPOLOGY_SPEC.vpcCidr}
            </p>
            <h1 className="font-display text-[26px] font-bold leading-tight tracking-[-0.02em] text-[#1A1B18]">
              {AWS_TOPOLOGY_SPEC.title}
            </h1>
            <p className="mt-0.5 font-sans text-[12px] text-[#4B4C45]">
              {AWS_TOPOLOGY_SPEC.subtitle}
            </p>
          </div>

          <div className="shrink-0 sm:max-w-[360px] sm:text-right">
            <div className="font-sans text-[13px] font-semibold text-[#1A1B18]">
              {PROFILE.name}
            </div>
            <div className="font-sans text-[11px] text-[#4B4C45]">
              {PROFILE.role} · {PROFILE.location}
            </div>
            <a
              href={AWS_TOPOLOGY_SPEC.repoUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-[9.5px] text-[#33577A] underline"
            >
              github.com/mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS
              <ArrowUpRight className="h-3 w-3 print:hidden" aria-hidden="true" />
            </a>
          </div>
        </header>

        {/* Dedicated Readable Mobile Flow Cards (<md, screen-only — zero pinch-zoom needed) */}
        <section
          aria-label="Mobile readable architecture breakdown"
          className="my-4 space-y-2.5 md:hidden print:hidden"
        >
          <p className="font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#4B4C45]">
            VPC · {AWS_TOPOLOGY_SPEC.vpcCidr} · 8 Subnets · 2 AZs
          </p>

          {[
            {
              step: '01',
              title: 'Internet → Internet Gateway',
              zone: 'Public edge',
              detail: 'Entry point for inbound browser HTTP/HTTPS traffic.',
              border: 'border-[#1A1B18]',
              bg: 'bg-white',
            },
            {
              step: '02',
              title: 'External Application Load Balancer',
              zone: `${getSubnet('A', 'public').cidr} · ${getSubnet('B', 'public').cidr}`,
              detail: 'Public subnets with NAT GW-A and NAT GW-B for private outbound updates.',
              border: 'border-[#1A1B18]',
              bg: 'bg-[#F5F4F0]',
            },
            {
              step: '03',
              title: 'NGINX Web Tier (AZ-A & AZ-B)',
              zone: `${getSubnet('A', 'web').cidr} · ${getSubnet('B', 'web').cidr}`,
              detail: 'Private Auto Scaling EC2 instances (1–4) serving React SPA and proxying /api/ inward.',
              border: 'border-dashed border-[#33577A]',
              bg: 'bg-[#FAF9F6]',
            },
            {
              step: '04',
              title: 'Internal ALB (/api/*)',
              zone: 'Private chained Security Group',
              detail: 'Accepts traffic exclusively from the Web Tier Security Group.',
              border: 'border-[#1A1B18]',
              bg: 'bg-white',
            },
            {
              step: '05',
              title: 'Node.js App Tier (AZ-A & AZ-B)',
              zone: `${getSubnet('A', 'app').cidr} · ${getSubnet('B', 'app').cidr}`,
              detail: 'Private Express API workers on port :3200 resolving /nodeapp/db/* via SSM.',
              border: 'border-dashed border-[#33577A]',
              bg: 'bg-[#FAF9F6]',
            },
            {
              step: '06',
              title: 'Isolated Amazon RDS MySQL (:3306)',
              zone: `${getSubnet('A', 'db').cidr} · ${getSubnet('B', 'db').cidr}`,
              detail: 'No IGW or NAT Gateway route. Port 3306 allowed strictly from the App Tier SG.',
              border: 'border-2 border-[#1A1B18]',
              bg: 'bg-[#F5F4F0]',
            },
          ].map((item, idx, arr) => (
            <div key={item.step} className="space-y-1.5">
              <div className={`rounded border p-3 ${item.border} ${item.bg}`}>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.06em] text-[#C43E22]">
                    Stage {item.step}
                  </span>
                  <span className="font-mono text-[9.5px] text-[#33577A]">{item.zone}</span>
                </div>
                <h2 className="mt-1 font-sans text-[14px] font-semibold text-[#1A1B18]">
                  {item.title}
                </h2>
                <p className="mt-0.5 font-sans text-[12px] leading-[1.45] text-[#4B4C45]">
                  {item.detail}
                </p>
              </div>
              {idx < arr.length - 1 && (
                <div className="flex justify-center font-mono text-[12px] leading-none text-[#C43E22]" aria-hidden="true">
                  ↓
                </div>
              )}
            </div>
          ))}

          <div className="pt-2">
            <p className="mb-2 font-mono text-[10px] font-semibold uppercase tracking-[0.08em] text-[#33577A]">
              Supporting Services
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {AWS_TOPOLOGY_SPEC.supportingServices.map((svc) => (
                <div
                  key={svc.name}
                  className="rounded border border-[#D0CCC0] bg-[#FAF9F6] p-2.5"
                >
                  <p className="font-sans text-[12.5px] font-semibold text-[#1A1B18]">
                    {svc.name}
                  </p>
                  <ul className="mt-1 space-y-0.5 font-mono text-[10px] text-[#4B4C45]">
                    {svc.lines.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Main Static Vector Drawing (Desktop & Print/PDF A4 Landscape untouched) */}
        <div className="my-2 hidden flex-1 md:block print:block">
          <svg
            viewBox="0 0 960 470"
            className="h-auto max-h-[118mm] w-full select-text"
            role="img"
            aria-label="Static one-page AWS VPC architecture diagram showing Internet ingress, External ALB, NGINX Web Tier across AZ-A and AZ-B, Internal ALB, Node.js App Tier, Isolated RDS MySQL, and supporting AWS services."
          >
            <defs>
              <marker id="sheet-arr-hot" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
                <path d="M 0 0 L 7 3.5 L 0 7 z" fill="#C43E22" />
              </marker>
              <pattern id="sheet-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="8" stroke="rgba(26,27,24,0.09)" strokeWidth="1.4" />
              </pattern>
            </defs>

            <text x="18" y="20" fontFamily="IBM Plex Mono, monospace" fontSize="10" fontWeight="600" fill="#1A1B18">
              VPC · 192.168.0.0/16 · 8 SUBNETS · 2 AZs
            </text>

            {/* 1. Internet -> IGW */}
            <rect x="312" y="3" width="168" height="25" fill="#FFFFFF" stroke="#1A1B18" strokeWidth="1.5" />
            <text x="396" y="19" textAnchor="middle" fontFamily="IBM Plex Sans, sans-serif" fontSize="11" fontWeight="600" fill="#1A1B18">
              1. Internet → IGW
            </text>

            {/* VPC Perimeter */}
            <rect x="18" y="36" width="756" height="422" fill="#FFFFFF" stroke="#1A1B18" strokeWidth="1.6" />

            {/* AZ Columns */}
            <rect x="32" y="46" width="356" height="402" fill="none" stroke="#C8C4B8" strokeWidth="1" />
            <text x="44" y="61" fontFamily="IBM Plex Mono, monospace" fontSize="9" fontWeight="600" fill="#4B4C45">
              AVAILABILITY ZONE A
            </text>

            <rect x="404" y="46" width="356" height="402" fill="none" stroke="#C8C4B8" strokeWidth="1" />
            <text x="748" y="61" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="9" fontWeight="600" fill="#4B4C45">
              AVAILABILITY ZONE B
            </text>

            {/* Band 1: Public Subnets */}
            <rect x="42" y="68" width="336" height="68" fill="#F5F4F0" stroke="#1A1B18" strokeWidth="1.2" />
            <text x="52" y="83" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#1A1B18">
              {getSubnet('A', 'public').infraLabel}
            </text>
            <rect x="414" y="68" width="336" height="68" fill="#F5F4F0" stroke="#1A1B18" strokeWidth="1.2" />
            <text x="740" y="83" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#1A1B18">
              {getSubnet('B', 'public').infraLabel}
            </text>

            {/* NAT Gateways */}
            <rect x="52" y="96" width="84" height="22" fill="#FFFFFF" stroke="#4B4C45" strokeWidth="1" />
            <text x="94" y="110" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#4B4C45">
              NAT GW-A
            </text>
            <rect x="656" y="96" width="84" height="22" fill="#FFFFFF" stroke="#4B4C45" strokeWidth="1" />
            <text x="698" y="110" textAnchor="middle" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#4B4C45">
              NAT GW-B
            </text>

            {/* 2. External ALB */}
            <rect x="246" y="92" width="300" height="36" fill="#1A1B18" stroke="#1A1B18" strokeWidth="1.5" />
            <text x="396" y="114" textAnchor="middle" fontFamily="IBM Plex Sans, sans-serif" fontSize="12" fontWeight="600" fill="#FFFFFF">
              2. External Application Load Balancer
            </text>

            {/* Band 2: Web Tier */}
            <rect x="42" y="150" width="336" height="78" fill="#FAF9F6" stroke="#33577A" strokeWidth="1.2" strokeDasharray="5 3" />
            <text x="52" y="165" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#33577A">
              {getSubnet('A', 'web').infraLabel}
            </text>
            <rect x="414" y="150" width="336" height="78" fill="#FAF9F6" stroke="#33577A" strokeWidth="1.2" strokeDasharray="5 3" />
            <text x="740" y="165" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#33577A">
              {getSubnet('B', 'web').infraLabel}
            </text>

            {[
              { x: 96, az: 'A' },
              { x: 472, az: 'B' },
            ].map(({ x, az }) => (
              <g key={az}>
                <rect x={x} y="176" width="224" height="38" fill="#FFFFFF" stroke="#1A1B18" strokeWidth="1.3" />
                <text x={x + 112} y="199" textAnchor="middle" fontFamily="IBM Plex Sans, sans-serif" fontSize="11.5" fontWeight="600" fill="#1A1B18">
                  3. NGINX Web Tier (AZ-{az})
                </text>
              </g>
            ))}

            {/* Band 3: Internal ALB & App Tier */}
            <rect x="42" y="274" width="336" height="84" fill="#FAF9F6" stroke="#33577A" strokeWidth="1.2" strokeDasharray="5 3" />
            <text x="52" y="289" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#33577A">
              {getSubnet('A', 'app').infraLabel}
            </text>
            <rect x="414" y="274" width="336" height="84" fill="#FAF9F6" stroke="#33577A" strokeWidth="1.2" strokeDasharray="5 3" />
            <text x="740" y="289" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#33577A">
              {getSubnet('B', 'app').infraLabel}
            </text>

            {/* 4. Internal ALB */}
            <rect x="266" y="234" width="260" height="34" fill="#FFFFFF" stroke="#1A1B18" strokeWidth="1.5" />
            <text x="396" y="255" textAnchor="middle" fontFamily="IBM Plex Sans, sans-serif" fontSize="11.5" fontWeight="600" fill="#1A1B18">
              4. Internal ALB (/api/*)
            </text>

            {[
              { x: 96, az: 'A' },
              { x: 472, az: 'B' },
            ].map(({ x, az }) => (
              <g key={az}>
                <rect x={x} y="306" width="224" height="38" fill="#FFFFFF" stroke="#1A1B18" strokeWidth="1.3" />
                <text x={x + 112} y="329" textAnchor="middle" fontFamily="IBM Plex Sans, sans-serif" fontSize="11.5" fontWeight="600" fill="#1A1B18">
                  5. Node.js App Tier (AZ-{az})
                </text>
              </g>
            ))}

            {/* Band 4: Isolated DB */}
            <rect x="42" y="372" width="336" height="70" fill="url(#sheet-hatch)" stroke="#1A1B18" strokeWidth="1.6" />
            <rect x="46" y="376" width="328" height="62" fill="none" stroke="#1A1B18" strokeWidth="0.7" />
            <text x="54" y="390" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#1A1B18">
              {getSubnet('A', 'db').infraLabel}
            </text>

            <rect x="414" y="372" width="336" height="70" fill="url(#sheet-hatch)" stroke="#1A1B18" strokeWidth="1.6" />
            <rect x="418" y="376" width="328" height="62" fill="none" stroke="#1A1B18" strokeWidth="0.7" />
            <text x="740" y="390" textAnchor="end" fontFamily="IBM Plex Mono, monospace" fontSize="8.5" fill="#1A1B18">
              {getSubnet('B', 'db').infraLabel}
            </text>

            <rect x="216" y="398" width="360" height="34" fill="#FFFFFF" stroke="#1A1B18" strokeWidth="1.6" />
            <text x="396" y="419" textAnchor="middle" fontFamily="IBM Plex Sans, sans-serif" fontSize="11.5" fontWeight="600" fill="#1A1B18">
              6. Amazon RDS MySQL (:3306 · App SG Only)
            </text>

            {/* Supporting Services Rail */}
            <rect x="788" y="36" width="156" height="422" fill="#FAF9F6" stroke="#4B4C45" strokeWidth="1.2" strokeDasharray="4 3" />
            <text x="800" y="56" fontFamily="IBM Plex Mono, monospace" fontSize="9" fontWeight="600" fill="#33577A">
              SUPPORTING SERVICES
            </text>
            {AWS_TOPOLOGY_SPEC.supportingServices.map((svc, idx) => {
              const y = 72 + idx * 94
              return (
                <g key={svc.name}>
                  <rect x="800" y={y} width="132" height="82" fill="#FFFFFF" stroke="#4B4C45" strokeWidth="1" />
                  <text x="809" y={y + 18} fontFamily="IBM Plex Sans, sans-serif" fontSize="11" fontWeight="600" fill="#1A1B18">
                    {svc.name}
                  </text>
                  {svc.lines.map((line, li) => (
                    <text key={line} x="809" y={y + 34 + li * 13} fontFamily="IBM Plex Mono, monospace" fontSize="8.2" fill="#4B4C45">
                      {line}
                    </text>
                  ))}
                </g>
              )
            })}

            {/* Normal Request Route Arrows */}
            <g fill="none" stroke="#C43E22" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" markerEnd="url(#sheet-arr-hot)">
              <path d="M 396 28 L 396 87" />
              <path d="M 296 128 L 296 140 L 266 140 L 266 171" />
              <path d="M 496 128 L 496 140 L 526 140 L 526 171" />
              <path d="M 208 214 L 208 251 L 261 251" />
              <path d="M 584 214 L 584 251 L 531 251" />
              <path d="M 332 268 L 332 288 L 266 288 L 266 301" />
              <path d="M 460 268 L 460 288 L 526 288 L 526 301" />
              <path d="M 266 344 L 266 393" />
              <path d="M 526 344 L 526 393" />
            </g>
          </svg>
        </div>

        {/* Footer: Legend + Design Decision + Verified Source */}
        <footer className="grid grid-cols-1 gap-4 border-t border-[#1A1B18] pt-2.5 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <div className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[#1A1B18]">
              Topology Legend
            </div>
            <ul className="space-y-1 font-sans text-[10.5px] leading-[1.35] text-[#4B4C45]">
              {AWS_TOPOLOGY_SPEC.legend.map((item) => (
                <li key={item.kind} className="flex items-center gap-2">
                  {item.kind === 'traffic' && (
                    <span className="inline-block h-[2.5px] w-4 shrink-0 bg-[#C43E22]" aria-hidden="true" />
                  )}
                  {item.kind === 'public' && (
                    <span className="inline-block h-[2px] w-4 shrink-0 bg-[#1A1B18]" aria-hidden="true" />
                  )}
                  {item.kind === 'private' && (
                    <span className="inline-block w-4 shrink-0 border-t-2 border-dashed border-[#33577A]" aria-hidden="true" />
                  )}
                  {item.kind === 'isolated' && (
                    <span className="inline-block h-[4px] w-4 shrink-0 border-y border-[#1A1B18]" aria-hidden="true" />
                  )}
                  <span>{item.label}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="border-l border-[#D0CCC0] pl-4 sm:col-span-7">
            <div className="mb-1 font-mono text-[9.5px] font-semibold uppercase tracking-[0.06em] text-[#C43E22]">
              Key Design Decision
            </div>
            <p className="font-sans text-[11px] leading-[1.42] text-[#1A1B18]">
              Only the External ALB sits in internet-routed public subnets. NGINX proxies{' '}
              <code className="font-mono text-[10px]">/api/</code> to the private Internal ALB, Node.js workers accept requests strictly from that Internal ALB Security Group, and RDS MySQL accepts port <code className="font-mono text-[10px]">3306</code> solely from the App Tier inside isolated subnets with no IGW or NAT route.
            </p>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 font-mono text-[9.5px] text-[#4B4C45]">
              <span>
                Source:{' '}
                <a href={AWS_TOPOLOGY_SPEC.sourceUrl} target="_blank" rel="noreferrer" className="text-[#33577A] underline">
                  {AWS_TOPOLOGY_SPEC.sourceRef}
                </a>
              </span>
              <span>
                Repository:{' '}
                <a href={AWS_TOPOLOGY_SPEC.repoUrl} target="_blank" rel="noreferrer" className="text-[#33577A] underline">
                  mayurpatil0708/Production-Grade-3-Tier-Web-Application-on-AWS
                </a>
              </span>
            </div>
          </div>
        </footer>
      </article>
    </div>
  )
}
