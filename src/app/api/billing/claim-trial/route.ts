import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Free trials are no longer available. Please choose a plan and complete payment via Razorpay.",
      code: "TRIAL_DISABLED",
    },
    { status: 410 }
  );
}
