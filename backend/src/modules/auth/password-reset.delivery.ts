// Password-reset delivery is implemented here and left inactive until a messaging plan is purchased.
// Uncomment the provider calls when SMS or email can be sent.

export async function deliverPasswordResetCode(target: { email: string | null; mobile: string | null }, code: string): Promise<void> {
  const destination = target.mobile ?? target.email;
  if (!destination) {
    return;
  }

  // await sendSms(destination, `Your Family OS password reset code is ${code}`);
  // await sendEmail(destination, 'Your Family OS password reset code', `Your code is ${code}`);
  void destination;

  // Local testing only. The code is never returned by the API.
  if (process.env.NODE_ENV !== 'production') {
    console.log(`Family OS password reset code (local only): ${code}`);
  }
}
