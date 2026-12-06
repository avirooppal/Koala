export interface SeedStartup {
  id: string;
  name: string;
  domain: string;
  website: string;
  description: string;
  sector: string;
  stage: string;
  fundingPublic: string;
  city: string;
  techStack: string[];
  links: { github?: string; linkedin?: string; careers?: string };
  provenance: string;
  founders: Array<{
    id: string;
    name: string;
    role: string;
    roleType: "founder" | "cto" | "engineering" | "product" | "growth";
    bio: string;
    timeline: Array<{ period: string; title: string; org: string }>;
    linkedinUrl?: string;
    githubUrl?: string;
    publicEmail?: string;
    provenance: string;
    facts: Array<{ kind: string; value: string; source: string }>;
  }>;
}

export const SEED_STARTUPS: SeedStartup[] = [
  {
    id: "st-setu",
    name: "Setu",
    domain: "setu.co",
    website: "https://setu.co",
    description: "API infrastructure for Indian fintechs — UPI, BBPS, Account Aggregator, and embedded finance.",
    sector: "Fintech",
    stage: "Series A",
    fundingPublic: "$15M (Acquired by Pine Labs)",
    city: "Bengaluru",
    techStack: ["Python", "Go", "FastAPI", "PostgreSQL", "Kafka", "AWS"],
    links: { github: "https://github.com/SetuHQ", careers: "https://setu.co/careers" },
    provenance: "Curated public directory (setu.co, GitHub SetuHQ)",
    founders: [
      {
        id: "f-sahil-kini",
        name: "Sahil Kini",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "IIT Madras alum. Previously Principal at Aspada, co-founded IndiaStack ecosystem initiatives.",
        timeline: [
          { period: "2018-Present", title: "Co-founder & CEO", org: "Setu" },
          { period: "2014-2018", title: "Principal", org: "Aspada" },
        ],
        provenance: "Public bio (setu.co/about, LinkedIn)",
        facts: [
          { kind: "education", value: "IIT Madras", source: "Public LinkedIn bio" },
          { kind: "company", value: "Aspada", source: "Public LinkedIn bio" },
          { kind: "interest", value: "fintech", source: "Company sector" },
        ],
      },
    ],
  },
  {
    id: "st-finbox",
    name: "FinBox",
    domain: "finbox.in",
    website: "https://finbox.in",
    description: "Embedded credit infrastructure and alternate-data underwriting APIs for Indian banks and NBFCs.",
    sector: "Fintech",
    stage: "Series A",
    fundingPublic: "$15M (A91 Partners)",
    city: "Bengaluru",
    techStack: ["Python", "FastAPI", "TypeScript", "React", "AWS", "Docker"],
    links: { careers: "https://finbox.in/careers" },
    provenance: "Curated public directory (finbox.in)",
    founders: [
      {
        id: "f-rajat-deshpande",
        name: "Rajat Deshpande",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "IIT Kharagpur alum. Building credit infrastructure for digital India.",
        timeline: [
          { period: "2015-Present", title: "Co-founder & CEO", org: "FinBox" },
          { period: "2012-2015", title: "Product", org: "Oracle" },
        ],
        provenance: "Public bio (finbox.in/about)",
        facts: [
          { kind: "education", value: "IIT Kharagpur", source: "Public founder bio" },
          { kind: "company", value: "Oracle", source: "Public founder bio" },
          { kind: "interest", value: "fintech", source: "Company sector" },
        ],
      },
    ],
  },
  {
    id: "st-sarvam",
    name: "Sarvam AI",
    domain: "sarvam.ai",
    website: "https://sarvam.ai",
    description: "Full-stack generative AI platform building sovereign Indian language models and voice agents.",
    sector: "AI/ML",
    stage: "Series A",
    fundingPublic: "$41M (Lightspeed, Peak XV)",
    city: "Bengaluru",
    techStack: ["Python", "PyTorch", "RAG", "LLM", "Kubernetes", "FastAPI"],
    links: { github: "https://github.com/sarvamai" },
    provenance: "Curated public directory (sarvam.ai, GitHub sarvamai)",
    founders: [
      {
        id: "f-vivek-raghavan",
        name: "Vivek Raghavan",
        role: "Co-founder",
        roleType: "founder",
        bio: "IIT Delhi & Carnegie Mellon alum. Former Chief AI Evangelist at EkStep / AI4Bharat.",
        timeline: [
          { period: "2023-Present", title: "Co-founder", org: "Sarvam AI" },
          { period: "2016-2023", title: "Chief AI Evangelist", org: "EkStep" },
        ],
        provenance: "Public bio (sarvam.ai)",
        facts: [
          { kind: "education", value: "IIT Delhi", source: "Public bio" },
          { kind: "company", value: "EkStep", source: "Public bio" },
          { kind: "interest", value: "AI/ML", source: "Company sector" },
        ],
      },
    ],
  },
  {
    id: "st-hasura",
    name: "Hasura",
    domain: "hasura.io",
    website: "https://hasura.io",
    description: "Instant GraphQL and Data Delivery APIs over databases with fine-grained authorization.",
    sector: "DevTools",
    stage: "Series B",
    fundingPublic: "$136M (Greenoaks, Nexus)",
    city: "Bengaluru",
    techStack: ["TypeScript", "GraphQL", "PostgreSQL", "Go", "Docker", "Kubernetes"],
    links: { github: "https://github.com/hasura" },
    provenance: "Curated public directory (hasura.io, GitHub hasura)",
    founders: [
      {
        id: "f-tanmai-gopal",
        name: "Tanmai Gopal",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "IIT Madras CS alum. Built Hasura to make data access instant for developers.",
        timeline: [
          { period: "2018-Present", title: "Co-founder & CEO", org: "Hasura" },
        ],
        githubUrl: "https://github.com/coco98",
        provenance: "Public bio (hasura.io, GitHub)",
        facts: [
          { kind: "education", value: "IIT Madras", source: "Public bio" },
          { kind: "skill", value: "GraphQL", source: "GitHub" },
        ],
      },
    ],
  },
  {
    id: "st-sprinto",
    name: "Sprinto",
    domain: "sprinto.com",
    website: "https://sprinto.com",
    description: "Automated security compliance (SOC 2, ISO 27001, GDPR) for cloud-native SaaS companies.",
    sector: "SaaS",
    stage: "Series B",
    fundingPublic: "$31M (Accel, Elevation)",
    city: "Bengaluru",
    techStack: ["TypeScript", "React", "Node.js", "PostgreSQL", "AWS"],
    links: { careers: "https://sprinto.com/careers" },
    provenance: "Curated public directory (sprinto.com)",
    founders: [
      {
        id: "f-girish-redkara",
        name: "Girish Redkara",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "Previously co-founded Recruiterbox (acquired). Building compliance automation.",
        timeline: [
          { period: "2020-Present", title: "Co-founder & CEO", org: "Sprinto" },
          { period: "2011-2018", title: "Co-founder", org: "Recruiterbox" },
        ],
        provenance: "Public bio (sprinto.com)",
        facts: [
          { kind: "company", value: "Recruiterbox", source: "Public bio" },
          { kind: "interest", value: "SaaS", source: "Company sector" },
        ],
      },
    ],
  },
  {
    id: "st-juspay",
    name: "Juspay",
    domain: "juspay.in",
    website: "https://juspay.in",
    description: "Payments orchestration and open-source Hyperswitch stack powering India's largest merchants.",
    sector: "Fintech",
    stage: "Series B",
    fundingPublic: "$88M (SoftBank, Accel)",
    city: "Bengaluru",
    techStack: ["Rust", "TypeScript", "React", "PostgreSQL", "Redis", "AWS"],
    links: { github: "https://github.com/juspay" },
    provenance: "Curated public directory (juspay.in, GitHub juspay)",
    founders: [
      {
        id: "f-vimal-kumar",
        name: "Vimal Kumar",
        role: "Founder & CEO",
        roleType: "founder",
        bio: "NIT Surathkal alum. Passionate about functional programming and payments infra.",
        timeline: [
          { period: "2012-Present", title: "Founder & CEO", org: "Juspay" },
        ],
        provenance: "Public bio (juspay.in)",
        facts: [
          { kind: "education", value: "NIT Surathkal", source: "Public bio" },
          { kind: "interest", value: "fintech", source: "Company sector" },
        ],
      },
    ],
  },
  {
    id: "st-smallcase",
    name: "smallcase",
    domain: "smallcase.com",
    website: "https://smallcase.com",
    description: "Thematic equity investing platform and wealth-tech infrastructure for Indian retail investors.",
    sector: "Fintech",
    stage: "Series B",
    fundingPublic: "$65M (Sequoia, Faering)",
    city: "Bengaluru",
    techStack: ["TypeScript", "React", "Node.js", "Python", "PostgreSQL", "AWS"],
    links: { github: "https://github.com/smallcase" },
    provenance: "Curated public directory (smallcase.com)",
    founders: [
      {
        id: "f-vasanth-kamath",
        name: "Vasanth Kamath",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "IIT Kharagpur alum. Built smallcase to modernize retail investing in India.",
        timeline: [
          { period: "2015-Present", title: "Co-founder & CEO", org: "smallcase" },
        ],
        provenance: "Public bio (smallcase.com)",
        facts: [
          { kind: "education", value: "IIT Kharagpur", source: "Public bio" },
          { kind: "interest", value: "fintech", source: "Company sector" },
        ],
      },
    ],
  },
  {
    id: "st-razorpay",
    name: "Razorpay",
    domain: "razorpay.com",
    website: "https://razorpay.com",
    description: "Full-stack payments and banking platform for Indian businesses.",
    sector: "Fintech",
    stage: "Growth",
    fundingPublic: "$741M (Peak XV, Tiger Global)",
    city: "Bengaluru",
    techStack: ["Go", "Python", "React", "TypeScript", "Kafka", "Kubernetes"],
    links: { github: "https://github.com/razorpay" },
    provenance: "Curated public directory (razorpay.com)",
    founders: [
      {
        id: "f-harshil-mathur",
        name: "Harshil Mathur",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "IIT Roorkee alum. Co-founded Razorpay in 2014.",
        timeline: [
          { period: "2014-Present", title: "Co-founder & CEO", org: "Razorpay" },
        ],
        provenance: "Public bio (razorpay.com)",
        facts: [
          { kind: "education", value: "IIT Roorkee", source: "Public bio" },
          { kind: "interest", value: "fintech", source: "Company sector" },
        ],
      },
    ],
  },
  {
    id: "st-exponent",
    name: "Exponent Energy",
    domain: "exponent.energy",
    website: "https://exponent.energy",
    description: "15-minute rapid charging tech and energy stack for commercial EVs in India.",
    sector: "Climate",
    stage: "Series B",
    fundingPublic: "$44M (Eight Roads, Lightspeed)",
    city: "Bengaluru",
    techStack: ["Python", "C++", "AWS", "Docker"],
    links: { careers: "https://exponent.energy/careers" },
    provenance: "Curated public directory (exponent.energy)",
    founders: [
      {
        id: "f-arun-vinayak",
        name: "Arun Vinayak",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "IIT Madras alum. Previously Chief Product Officer at Ather Energy.",
        timeline: [
          { period: "2020-Present", title: "Co-founder & CEO", org: "Exponent Energy" },
          { period: "2014-2020", title: "Chief Product Officer", org: "Ather Energy" },
        ],
        provenance: "Public bio (exponent.energy)",
        facts: [
          { kind: "education", value: "IIT Madras", source: "Public bio" },
          { kind: "company", value: "Ather Energy", source: "Public bio" },
        ],
      },
    ],
  },
  {
    id: "st-pixxel",
    name: "Pixxel",
    domain: "pixxel.space",
    website: "https://pixxel.space",
    description: "Hyperspectral earth-imaging satellite constellation and planetary analytics platform.",
    sector: "AI/ML",
    stage: "Series B",
    fundingPublic: "$71M (Google, Radical Ventures)",
    city: "Bengaluru",
    techStack: ["Python", "PyTorch", "AWS", "Kubernetes"],
    links: { careers: "https://pixxel.space/careers" },
    provenance: "Curated public directory (pixxel.space)",
    founders: [
      {
        id: "f-awais-ahmed",
        name: "Awais Ahmed",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "BITS Pilani alum. Started Pixxel while in college to build hyperspectral satellites.",
        timeline: [
          { period: "2019-Present", title: "Co-founder & CEO", org: "Pixxel" },
        ],
        provenance: "Public bio (pixxel.space)",
        facts: [
          { kind: "education", value: "BITS Pilani", source: "Public bio" },
        ],
      },
    ],
  },
  {
    id: "st-neyza",
    name: "Neysa",
    domain: "neysa.ai",
    website: "https://neysa.ai",
    description: "AI cloud and GPU infrastructure platform tailored for enterprises in India.",
    sector: "AI/ML",
    stage: "Seed",
    fundingPublic: "$20M (Matrix Partners, Nexus)",
    city: "Mumbai",
    techStack: ["Python", "PyTorch", "Kubernetes", "Docker", "Go"],
    links: { careers: "https://neysa.ai" },
    provenance: "Curated public directory (neysa.ai)",
    founders: [
      {
        id: "f-sharad-sanghi",
        name: "Sharad Sanghi",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "IIT Bombay alum. Previously founded Netmagic Solutions.",
        timeline: [
          { period: "2023-Present", title: "Co-founder & CEO", org: "Neysa" },
          { period: "1998-2023", title: "Founder", org: "Netmagic" },
        ],
        provenance: "Public bio (neysa.ai)",
        facts: [
          { kind: "education", value: "IIT Bombay", source: "Public bio" },
          { kind: "company", value: "Netmagic", source: "Public bio" },
        ],
      },
    ],
  },
  {
    id: "st-bureau",
    name: "Bureau",
    domain: "bureau.id",
    website: "https://bureau.id",
    description: "No-code identity verification, fraud prevention, and compliance orchestration for fintechs.",
    sector: "Fintech",
    stage: "Series A",
    fundingPublic: "$16.5M (Sorenson, Quona)",
    city: "Bengaluru",
    techStack: ["Go", "Python", "TypeScript", "React", "Kafka", "AWS"],
    links: { careers: "https://bureau.id/careers" },
    provenance: "Curated public directory (bureau.id)",
    founders: [
      {
        id: "f-ranjan-reddy",
        name: "Ranjan Reddy",
        role: "Founder & CEO",
        roleType: "founder",
        bio: "Previously founded Qubecell (acquired by Boku). Building trust infra for digital businesses.",
        timeline: [
          { period: "2020-Present", title: "Founder & CEO", org: "Bureau" },
        ],
        provenance: "Public bio (bureau.id)",
        facts: [
          { kind: "interest", value: "fintech", source: "Company sector" },
        ],
      },
    ],
  },
  {
    id: "st-orangehealth",
    name: "Orange Health Labs",
    domain: "orangehealth.in",
    website: "https://orangehealth.in",
    description: "60-minute at-home diagnostic lab testing across major Indian metros.",
    sector: "HealthTech",
    stage: "Series B",
    fundingPublic: "$35M (Accel, General Catalyst)",
    city: "Bengaluru",
    techStack: ["Python", "FastAPI", "React", "TypeScript", "PostgreSQL"],
    links: { careers: "https://orangehealth.in/careers" },
    provenance: "Curated public directory (orangehealth.in)",
    founders: [
      {
        id: "f-dhruv-gupta",
        name: "Dhruv Gupta",
        role: "Co-founder",
        roleType: "founder",
        bio: "IIT Delhi alum. Previously at Practo.",
        timeline: [
          { period: "2020-Present", title: "Co-founder", org: "Orange Health Labs" },
          { period: "2015-2019", title: "Product", org: "Practo" },
        ],
        provenance: "Public bio (orangehealth.in)",
        facts: [
          { kind: "education", value: "IIT Delhi", source: "Public bio" },
          { kind: "company", value: "Practo", source: "Public bio" },
        ],
      },
    ],
  },
  {
    id: "st-porter",
    name: "Porter",
    domain: "porter.in",
    website: "https://porter.in",
    description: "On-demand intra-city logistics and enterprise freight marketplace.",
    sector: "Logistics",
    stage: "Growth",
    fundingPublic: "$150M (Tiger Global, Peak XV)",
    city: "Bengaluru",
    techStack: ["Go", "Python", "React", "Kafka", "PostgreSQL", "AWS"],
    links: { careers: "https://porter.in/careers" },
    provenance: "Curated public directory (porter.in)",
    founders: [
      {
        id: "f-pranav-goel",
        name: "Pranav Goel",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "IIT Kharagpur alum. Co-founded Porter to organize intra-city trucking.",
        timeline: [
          { period: "2014-Present", title: "Co-founder & CEO", org: "Porter" },
        ],
        provenance: "Public bio (porter.in)",
        facts: [
          { kind: "education", value: "IIT Kharagpur", source: "Public bio" },
        ],
      },
    ],
  },
  {
    id: "st-ultrahuman",
    name: "Ultrahuman",
    domain: "ultrahuman.com",
    website: "https://ultrahuman.com",
    description: "Metabolic health wearables (Ring AIR) and biomarker tracking platform.",
    sector: "HealthTech",
    stage: "Series B",
    fundingPublic: "$60M (Blume, Peak XV)",
    city: "Bengaluru",
    techStack: ["Python", "TypeScript", "React", "Next.js", "AWS"],
    links: { careers: "https://ultrahuman.com/careers" },
    provenance: "Curated public directory (ultrahuman.com)",
    founders: [
      {
        id: "f-mohit-kumar",
        name: "Mohit Kumar",
        role: "Co-founder & CEO",
        roleType: "founder",
        bio: "Previously co-founded Runnr (merged with Zomato). Building consumer health hardware.",
        timeline: [
          { period: "2019-Present", title: "Co-founder & CEO", org: "Ultrahuman" },
          { period: "2015-2017", title: "Co-founder", org: "Runnr" },
        ],
        provenance: "Public bio (ultrahuman.com)",
        facts: [
          { kind: "company", value: "Runnr", source: "Public bio" },
        ],
      },
    ],
  },
];
