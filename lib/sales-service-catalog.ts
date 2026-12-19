export const SALES_OTHER_SERVICE = "OTHER";

export const SALES_SERVICE_CATALOG: Record<string, readonly string[]> = {
  "thephotoworks": [
    "Wedding Documentation",
    "Prewedding Documentation",
    "Fashion",
    "Other Documentation",
  ],
  "bliss-by-puy": [
    "Wedding Makeup",
    "Prewedding Makeup",
    "Engagement Makeup",
    "Party Makeup",
    "Bliss by team Makeup",
  ],
  "photohomestudio": [
    "Family Photoshoot",
    "Personal Photoshoot",
    "Graduation Outdoor Photoshoot",
    "Graduation Studio Photoshoot",
    "Event Photoshoot",
    "Group Photoshoot",
  ],
  "jengkar-visual": ["Video Profile", "Image Coorporate"],
  "jengkar-media": ["Social Media Management", "Brand Re-Branding", "Logo Re-Branding"],
  "waju-attire": [
    "Sewa Perdana Gaun",
    "Sewa Perdana Kebaya",
    "Sewa Gaun",
    "Sewa Kebaya",
    "Sewa Beskap",
    "Sewa Kebaya non Pengantin",
    "Sewa Alat Panggih",
    "Sewa Perhiasan Pengantin",
    "Sewa Blangkon",
    "Sewa Jarit",
    "Sewa Selop",
  ],
};

export function resolveSalesService(
  brandSlug: string,
  preset: string,
  customService: string,
) {
  const services = SALES_SERVICE_CATALOG[brandSlug] ?? [];

  if (preset === SALES_OTHER_SERVICE) {
    const custom = customService.trim().slice(0, 160);
    if (!custom) throw new Error("Nama layanan lainnya wajib diisi.");
    return custom;
  }

  if (!services.includes(preset)) {
    throw new Error("Layanan tidak sesuai dengan brand yang dipilih.");
  }

  return preset;
}
