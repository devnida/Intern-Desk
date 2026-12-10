import { getCatalog } from "@/lib/queries";

/** The whole public dataset as one JSON file: cached, so the database is read about once an hour. */
export async function GET() {
  return Response.json(await getCatalog());
}
