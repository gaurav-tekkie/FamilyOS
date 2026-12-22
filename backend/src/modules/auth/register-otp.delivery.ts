// Registration OTP delivery is implemented here and left inactive until a messaging plan is purchased.
// Uncomment the provider calls, set REGISTER_OTP_ENABLED=true, and uncomment the register-screen OTP block.

export async function deliverRegisterOtp(target: { email: string | null; mobile: string | null }, code: string): Promise<void> {
  const destination = target.mobile ?? target.email;
  if (!destination) {
    return;
  }

  // await sendSms(destination, `Your Family OS registration code is ${code}`);
  // await sendEmail(destination, 'Your Family OS registration code', `Your code is ${code}`);
  void destination;
  void code;
}

export function registerOtpEnabled(): boolean {
  return process.env.REGISTER_OTP_ENABLED === 'true';
}
