import { prisma } from "../lib/prisma";
import { processMissingCheckoutAttendances } from "../lib/attendance-review";

async function main() {
  const startedAt = new Date();
  const result = await processMissingCheckoutAttendances(startedAt);

  console.log(
    JSON.stringify(
      {
        ok: true,
        processedAt: startedAt.toISOString(),
        missingCheckoutMarked: result.missingCheckoutMarked,
        autoClosed: result.autoClosed,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error("Failed to process missing checkout attendances.");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
