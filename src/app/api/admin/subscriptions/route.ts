import { NextResponse } from "next/server";

const GONE_RESPONSE = {
  error:
    "Manual subscription activation has been removed. All subscriptions are activated automatically via Razorpay payment verification.",
  code: "MANUAL_ACTIVATION_DISABLED",
};

export async function GET() {
  return NextResponse.json(GONE_RESPONSE, { status: 410 });
}

export async function POST() {
  return NextResponse.json(GONE_RESPONSE, { status: 410 });
}

export async function PATCH() {
  return NextResponse.json(GONE_RESPONSE, { status: 410 });
}

export async function DELETE() {
  return NextResponse.json(GONE_RESPONSE, { status: 410 });
}
