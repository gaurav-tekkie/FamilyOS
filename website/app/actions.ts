"use server";

export type FormState = {
  ok: boolean;
  message: string;
  mailto?: string;
};

function clean(value: FormDataEntryValue | null, max = 2000) {
  return String(value ?? "").trim().slice(0, max);
}

function validEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export async function submitMessage(_prev: FormState, formData: FormData): Promise<FormState> {
  const intent = clean(formData.get("intent"), 40);
  const name = clean(formData.get("name"), 120);
  const email = clean(formData.get("email"), 160);
  const topic = clean(formData.get("topic"), 80);
  const message = clean(formData.get("message"), 4000);

  if (!validEmail(email)) {
    return { ok: false, message: "Enter a valid email address." };
  }
  if (intent === "contact" && message.length < 8) {
    return { ok: false, message: "Add a short message so we know how to help." };
  }

  const subject =
    intent === "waitlist" ? "FamilyOS waitlist" : intent === "newsletter" ? "FamilyOS newsletter" : `FamilyOS: ${topic || "Support"}`;
  const body = [`Name: ${name || "Not provided"}`, `Email: ${email}`, topic ? `Topic: ${topic}` : "", message].filter(Boolean).join("\n");
  const mailto = `mailto:support@familyos.app?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  const webhook = process.env.CONTACT_WEBHOOK_URL;
  if (webhook) {
    const response = await fetch(webhook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intent, name, email, topic, message }),
    });
    if (!response.ok) {
      return { ok: false, message: "We could not send that just now. Email support@familyos.app and we will reply.", mailto };
    }
    return { ok: true, message: "Received. We will reply at the address you entered." };
  }

  if (intent === "newsletter" || intent === "waitlist") {
    return {
      ok: true,
      message: "Email delivery is not connected on this server yet. Send the prepared note so we receive your address.",
      mailto,
    };
  }

  return {
    ok: true,
    message: "Your note is ready. Send the prepared email and we will reply from support@familyos.app.",
    mailto,
  };
}
