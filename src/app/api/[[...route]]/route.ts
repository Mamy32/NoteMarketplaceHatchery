import type { NextRequest } from 'next/server';
import { handleApiRequest } from '../../../server-bridge/handler';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  return handleApiRequest(req);
}
export async function POST(req: NextRequest) {
  return handleApiRequest(req);
}
export async function PUT(req: NextRequest) {
  return handleApiRequest(req);
}
export async function PATCH(req: NextRequest) {
  return handleApiRequest(req);
}
export async function DELETE(req: NextRequest) {
  return handleApiRequest(req);
}
export async function OPTIONS(req: NextRequest) {
  return handleApiRequest(req);
}
export async function HEAD(req: NextRequest) {
  return handleApiRequest(req);
}
