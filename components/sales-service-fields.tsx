"use client";

import { useMemo, useState } from "react";

import {
  SALES_OTHER_SERVICE,
  SALES_SERVICE_CATALOG,
} from "@/lib/sales-service-catalog";

type BrandOption = {
  id: string;
  name: string;
  slug: string;
};

export function SalesServiceFields({ brands }: { brands: BrandOption[] }) {
  const [brandId, setBrandId] = useState(brands[0]?.id ?? "");
  const [service, setService] = useState("");
  const selectedBrand = useMemo(
    () => brands.find((brand) => brand.id === brandId),
    [brandId, brands],
  );
  const services = selectedBrand ? SALES_SERVICE_CATALOG[selectedBrand.slug] ?? [] : [];

  function changeBrand(nextBrandId: string) {
    setBrandId(nextBrandId);
    setService("");
  }

  return (
    <>
      <label className="sales-field">
        <span>Brand</span>
        <select
          className="sales-input"
          name="brandId"
          onChange={(event) => changeBrand(event.target.value)}
          required
          value={brandId}
        >
          {brands.map((brand) => (
            <option key={brand.id} value={brand.id}>{brand.name}</option>
          ))}
        </select>
      </label>
      <label className="sales-field">
        <span>Layanan</span>
        <select
          className="sales-input"
          name="servicePreset"
          onChange={(event) => setService(event.target.value)}
          required
          value={service}
        >
          <option value="">Pilih layanan</option>
          {services.map((item) => <option key={item} value={item}>{item}</option>)}
          <option value={SALES_OTHER_SERVICE}>Other</option>
        </select>
      </label>
      {service === SALES_OTHER_SERVICE ? (
        <label className="sales-field sales-field-wide">
          <span>Nama layanan lainnya</span>
          <input
            className="sales-input"
            maxLength={160}
            name="serviceOther"
            placeholder="Tulis layanan secara manual"
            required
          />
        </label>
      ) : null}
    </>
  );
}
