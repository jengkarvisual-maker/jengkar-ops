import { EmployeePersonalityType } from "@prisma/client";

type HumanDesignTypeKey = "generator" | "manifestingGenerator" | "manifestor" | "projector";

type HumanDesignTypeConfig = {
  label: string;
  emails: string[];
  quote: string;
};

export type HumanDesignProfile = {
  type: string;
  quote: string;
};

export const EMPLOYEE_PERSONALITY_LABELS: Record<EmployeePersonalityType, string> = {
  GENERATOR: "Generator",
  MANIFESTOR: "Manifestor",
  MANIFESTING_GENERATOR: "Manifesting Generator",
  PROJECTOR: "Projector",
  REFLECTOR: "Reflector",
};

const HUMAN_DESIGN_TYPES: Record<HumanDesignTypeKey, HumanDesignTypeConfig> = {
  generator: {
    label: "Generator",
    emails: ["nuz@rumahjengkar.com", "ndog@rumahjengkar.com", "cepi@rumahjengkar.com"],
    quote:
      "“Aku tidak perlu mengejar semua hal; tugasku hanya merespons apa yang benar-benar menghidupkan energiku, lalu membiarkan kepuasan menunjukkan bahwa aku berada di jalan yang tepat.” - Generator",
  },
  manifestingGenerator: {
    label: "Manifesting Generator",
    emails: [
      "nandha@rumahjengkar.com",
      "opang@rumahjengkar.com",
      "zaka@rumahjengkar.com",
      "yongki@rumahjengkar.com",
    ],
    quote:
      "“Aku tidak harus tahu seluruh jalannya; cukup dengarkan respons tubuhku, bergerak ketika energinya hidup, dan izinkan arah berubah tanpa merasa gagal.” - Manifesting Generator",
  },
  manifestor: {
    label: "Manifestor",
    emails: ["arif@rumahjengkar.com", "sindy@rumahjengkar.com"],
    quote:
      "“Aku tidak perlu menunggu dunia memberiku izin untuk bergerak; ketika dorongan itu jelas, aku boleh memulai jalanku sendiri—cukup informasikan, lalu bergerak tanpa kehilangan kedamaian.” - Manifestor",
  },
  projector: {
    label: "Projector",
    emails: ["nong@rumahjengkar.com"],
    quote:
      "“Aku tidak perlu memaksa diriku untuk terlihat dan membuktikan nilainya; tugasku adalah mengenali apa yang kulihat dengan jelas, menjaga energiku, dan hadir ketika pengakuan serta undangan yang tepat datang.” - Projector",
  },
};

const HUMAN_DESIGN_BY_EMAIL = Object.values(HUMAN_DESIGN_TYPES).reduce(
  (map, item) => {
    item.emails.forEach((email) => {
      map.set(email, {
        type: item.label,
        quote: item.quote,
      });
    });

    return map;
  },
  new Map<string, HumanDesignProfile>(),
);

export function getHumanDesignProfile(email: string | null | undefined) {
  const normalizedEmail = String(email ?? "").trim().toLowerCase();
  return HUMAN_DESIGN_BY_EMAIL.get(normalizedEmail) ?? null;
}

export function resolveEmployeeQuoteProfile(input: {
  email: string | null | undefined;
  name: string;
  quote?: string | null;
  personalityType?: EmployeePersonalityType | null;
}) {
  const normalizedQuote = String(input.quote ?? "").trim();
  const personalityLabel = input.personalityType
    ? EMPLOYEE_PERSONALITY_LABELS[input.personalityType]
    : null;

  if (normalizedQuote && personalityLabel) {
    return {
      quote: `"${normalizedQuote}" - ${input.name} / ${personalityLabel}`,
      type: personalityLabel,
    };
  }

  return getHumanDesignProfile(input.email);
}
