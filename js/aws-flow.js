(function () {
  function initAwsFlowDemo() {
    var root = document.getElementById("aws-vpc-flow-demo");
    if (!root) return;

    var steps = [
      {
        label: "Step 1 of 5 · Inbound Traffic (User → Cloudflare → Public Subnet ALB :443 → Private Subnet App)",
        text: "Client HTTPS requests hit Cloudflare first, then enter the VPC through the Internet Gateway into the Public ALB living inside the Public Subnets—where port 443 from Cloudflare IPs is the only exposed ingress and zero apps run. The ALB forwards traffic across the Private Subnet boundary to ECS/EC2 workloads launched with assign_public_ip = false (Task SG accepts only the ALB SG), which then talk to PostgreSQL, cache, and OpenBao.",
        trace:
          "Inbound: User → Cloudflare (WAF/TLS) → IGW → Public ALB (:443 in Public Subnets)\n" +
          "       → Private App (assign_public_ip = false) → PostgreSQL / OpenBao\n\n" +
          "Public Subnets:  ALB (:443, Cloudflare SG) + NAT Gateways only — 0 apps\n" +
          "Private Subnets: all apps & data; Task SG allows inbound only from ALB SG",
        mode: "is-active",
        marker: "url(#aws-arrow-in)",
        nodes: ["user", "cloudflare", "igw-in", "pub-alb", "app-a", "app-b", "app-g", "data-a", "data-b", "data-g"],
        edges: ["user-cf", "cf-igw", "igw-alb", "alb-bus", "bus-a", "bus-b", "bus-g", "app-data-a", "app-data-b", "app-data-g"],
        hiddenEdges: ["app-nat-a", "app-nat-b", "app-nat-g"]
      },
      {
        label: "Step 2 of 5 · Internal Traffic (Private Subnet Services ↔ Internal ALB/NLB)",
        text: "Internal microservices communicate inside the Private Subnets through private Application/Network Load Balancers and Route53 Private Hosted Zones (*.prod.example.net). Public ALBs never chain into internal ALBs; internal LBs handle private service-to-service traffic enforced by SG-to-SG rules.",
        trace:
          "Internal: Private App → Internal ALB/NLB → Target Service → Data\n\n" +
          "DNS:       Route53 Private Hosted Zone (prod.example.net)\n" +
          "Isolation: Private subnets only, SG-to-SG allowlists across /21 blocks",
        mode: "is-active",
        marker: "url(#aws-arrow-in)",
        nodes: ["app-a", "ilb-b", "app-b", "data-b"],
        edges: ["ew-a-ilb", "ew-ilb-b-app", "app-data-b"],
        hiddenEdges: ["app-vpce-b"],
        dimZones: ["public", "external", "vpce"],
        focusZones: ["private"]
      },
      {
        label: "Step 3 of 5 · AWS Private Connectivity (VPC Endpoints — No NAT Required)",
        text: "Calls to AWS service APIs—S3, ECR image pulls, ECS, KMS, CloudWatch Logs, SSM (ssmmessages), and RDS/ElastiCache management APIs—stay inside the AWS backbone via Gateway and Interface VPC Endpoints. Database and cache data connections stay directly on private subnets.",
        trace:
          "PrivateLink: Private App → VPC Endpoints → S3 · ECR · ECS · KMS · Logs · SSM\n" +
          "Management:  RDS / ElastiCache control-plane APIs (data stays on private subnets)\n\n" +
          "NAT Gateway hops: 0 (avoids NAT data charges & public internet hops)",
        mode: "is-active",
        marker: "url(#aws-arrow-in)",
        nodes: ["app-a", "app-b", "app-g", "vpce-core", "aws-svc"],
        edges: ["app-vpce-a", "app-vpce-b", "app-vpce-g", "vpce-trunk", "vpce-aws"],
        hiddenEdges: ["ew-a-ilb"],
        dimZones: ["public", "external"],
        focusZones: ["private", "vpce"]
      },
      {
        label: "Step 4 of 5 · Outbound Traffic (AWS Reply → Private Apps → Public Subnet NAT → Internet)",
        text: "Replies from AWS service APIs return privately over VPC Endpoints in reverse (blue) into the Private Subnet App Tiers. When apps initiate outbound calls to external APIs or webhooks (green), traffic routes from the Private Subnets up to the per-AZ NAT Gateways (living in Public Subnets with static EIPs) and out via the Internet Gateway—blocking all unsolicited inbound connections.",
        trace:
          "AWS Reply (blue):  AWS Service APIs → VPC Endpoints → Private App (reverse path)\n" +
          "Outbound  (green): Private App (AZ A / B / C..G) → NAT Gateways (EIP) → IGW → Internet\n\n" +
          "Private route table: 0.0.0.0/0 → NAT Gateway (in Public Subnet)\n" +
          "Security:            unsolicited inbound via NAT is blocked by design",
        mode: "is-egress",
        marker: "url(#aws-arrow-out)",
        nodes: ["aws-svc", "vpce-core", "app-a", "app-b", "app-g", "nat-pub", "igw-out", "ext-internet"],
        nodeModes: {
          "aws-svc": "is-active",
          "vpce-core": "is-active"
        },
        edges: [
          "aws-vpce-ret", "vpce-trunk-ret", "vpce-app-a-ret", "vpce-app-b-ret", "vpce-app-g-ret",
          "app-nat-a", "app-nat-b", "app-nat-g", "nat-to-igw", "igw-to-net"
        ],
        hiddenEdges: ["app-vpce-a", "app-vpce-b", "app-vpce-g", "vpce-trunk", "vpce-aws", "alb-bus", "bus-a", "bus-b", "bus-g", "ew-a-ilb"],
        edgeModes: {
          "aws-vpce-ret": { mode: "is-active", marker: "url(#aws-arrow-in)" },
          "vpce-trunk-ret": { mode: "is-active", marker: "url(#aws-arrow-in)" },
          "vpce-app-a-ret": { mode: "is-active", marker: "url(#aws-arrow-in)" },
          "vpce-app-b-ret": { mode: "is-active", marker: "url(#aws-arrow-in)" },
          "vpce-app-g-ret": { mode: "is-active", marker: "url(#aws-arrow-in)" }
        }
      },
      {
        label: "Step 5 of 5 · Zero-Trust Operator Access (Tailnet Split DNS + Audited SSM Exec)",
        text: "No public SSH or public admin UIs exist. Tailscale Split DNS forwards *.prod.example.net queries to the VPC Route53 Resolver / in-VPC forwarder while the tailnet carries encrypted access to OpenBao and metrics. Interactive container access uses separate IAM-authorized ECS Exec over Systems Manager (ssmmessages) with 365-day KMS-encrypted transcripts.",
        trace:
          "DNS & Ops: Operator → Tailscale Split DNS → Route53 Resolver → OpenBao / Metrics\n" +
          "ECS Exec:  Operator → AWS SSO / IAM → SSM (ssmmessages) → Private ECS Task\n\n" +
          "Public SSH / Bastions: none\n" +
          "Audit: CloudTrail ExecuteCommand + KMS-encrypted CloudWatch transcripts",
        mode: "is-private",
        marker: "url(#aws-arrow-priv)",
        nodes: ["operator", "private-dns", "audit-box", "data-g", "app-g"],
        edges: ["op-to-dns", "op-to-audit", "dns-to-data", "audit-to-app"],
        dimZones: ["public", "external", "vpce"],
        focusZones: ["private"],
        focusClass: "is-focused-priv"
      }
    ];

    var current = 0;
    var timer = null;
    var pills = root.querySelectorAll(".flow-step-pill");
    var nodes = root.querySelectorAll("[data-node]");
    var edges = root.querySelectorAll("[data-edge]");
    var zoneEls = root.querySelectorAll("[data-zone]");
    var playBtn = root.querySelector('[data-action="play"]');
    var explainStep = root.querySelector("[data-explain-step]");
    var explainText = root.querySelector("[data-explain-text]");
    var traceCode = root.querySelector("[data-trace-code]");

    function render(idx) {
      current = (idx + steps.length) % steps.length;
      var st = steps[current];
      root.setAttribute("data-step", String(current));
      pills.forEach(function (p, i) {
        var active = i === current;
        p.classList.toggle("is-active", active);
        if (active) {
          p.setAttribute("aria-current", "step");
        } else {
          p.removeAttribute("aria-current");
        }
      });
      zoneEls.forEach(function (el) {
        var z = el.getAttribute("data-zone");
        var dimmed = st.dimZones && st.dimZones.indexOf(z) !== -1;
        var focused = st.focusZones && st.focusZones.indexOf(z) !== -1;
        el.classList.remove("is-dimmed", "is-focused", "is-focused-priv");
        if (dimmed) el.classList.add("is-dimmed");
        if (focused && (el.classList.contains("flow-zone-sub") || el.classList.contains("flow-zone-label"))) {
          el.classList.add(st.focusClass || "is-focused");
        }
      });
      nodes.forEach(function (n) {
        var id = n.getAttribute("data-node");
        var nodeMode = (st.nodeModes && st.nodeModes[id]) ? st.nodeModes[id] : st.mode;
        n.classList.remove("is-active", "is-egress", "is-private");
        if (st.nodes.indexOf(id) !== -1) n.classList.add(nodeMode);
      });
      edges.forEach(function (e) {
        var id = e.getAttribute("data-edge");
        var active = st.edges.indexOf(id) !== -1;
        var hidden = st.hiddenEdges && st.hiddenEdges.indexOf(id) !== -1;
        var override = st.edgeModes && st.edgeModes[id];
        var edgeMode = override ? override.mode : st.mode;
        var edgeMarker = override ? override.marker : st.marker;
        e.classList.remove("is-active", "is-egress", "is-private", "is-hidden");
        if (hidden) e.classList.add("is-hidden");
        if (active) e.classList.add(edgeMode);
        if (e.getAttribute("data-arrow") === "end") {
          e.setAttribute("marker-end", active ? edgeMarker : "url(#aws-arrow-idle)");
        }
      });
      if (explainStep) explainStep.textContent = st.label;
      if (explainText) explainText.textContent = st.text;
      if (traceCode) traceCode.textContent = st.trace;
    }

    function stopPlay(pauseMotion) {
      if (timer) {
        clearInterval(timer);
        timer = null;
      }
      if (playBtn) playBtn.textContent = "▶ Play";
      root.classList.toggle("is-paused", Boolean(pauseMotion));
    }

    function startPlay() {
      stopPlay(false);
      if (current === steps.length - 1) {
        render(0);
      }
      if (playBtn) playBtn.textContent = "⏸ Pause";
      timer = setInterval(function () {
        if (current === steps.length - 1) {
          stopPlay(false);
          return;
        }
        render(current + 1);
      }, 3600);
    }

    root.addEventListener("click", function (e) {
      var btn = e.target.closest("button");
      if (!btn) return;
      var action = btn.getAttribute("data-action");
      var gotoStep = btn.getAttribute("data-goto");
      if (action === "prev") {
        stopPlay(false);
        render(current - 1);
      } else if (action === "next") {
        stopPlay(false);
        render(current + 1);
      } else if (action === "reset") {
        stopPlay(false);
        render(0);
      } else if (action === "play") {
        if (timer) {
          stopPlay(true);
        } else {
          startPlay();
        }
      } else if (gotoStep !== null) {
        stopPlay(false);
        render(parseInt(gotoStep, 10));
      }
    });

    render(0);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAwsFlowDemo);
  } else {
    initAwsFlowDemo();
  }
})();
