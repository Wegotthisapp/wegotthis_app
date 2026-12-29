// Phone verification (SMS code). Supabase sends the code through Twilio
// Verify and marks the phone confirmed; supabase/phone_verification.sql
// copies that into profiles.phone_verified.

import { useEffect, useState } from "react";
import { supabase } from "./supabaseClient";
import { useAuth } from "../auth/useAuth";

export const PHONE_VERIFIED_EVENT = "jagodoo:phone-verified";

// "+39 333 123 4567" / "333 1234567" / "0039..." -> "+393331234567".
// Numbers without a country code are taken as Italian.
export function normalizePhone(raw) {
  let s = String(raw || "").replace(/[\s().-]/g, "");
  if (s.startsWith("00")) s = "+" + s.slice(2);
  if (!s.startsWith("+")) s = "+39" + s.replace(/^0+(?=3)/, "");
  return /^\+[1-9]\d{7,14}$/.test(s) ? s : null;
}

export async function sendPhoneCode(phone) {
  const { error } = await supabase.auth.updateUser({ phone });
  if (error) throw error;
}

export async function confirmPhoneCode(phone, token) {
  const { error } = await supabase.auth.verifyOtp({ phone, token, type: "phone_change" });
  if (error) throw error;
  window.dispatchEvent(new Event(PHONE_VERIFIED_EVENT));
}

// Is the logged-in person's phone verified? null while loading.
export function usePhoneVerified() {
  const { user } = useAuth();
  const [verified, setVerified] = useState(null);

  useEffect(() => {
    if (!user?.id) {
      setVerified(null);
      return;
    }
    let alive = true;
    const load = async () => {
      const { data, error } = await supabase
        .from("profiles")
        .select("phone_verified")
        .eq("id", user.id)
        .maybeSingle();
      if (!alive) return;
      // Before the SQL is run the column doesn't exist: don't block anyone.
      if (error) setVerified(true);
      else setVerified(Boolean(data?.phone_verified));
    };
    load();
    window.addEventListener(PHONE_VERIFIED_EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(PHONE_VERIFIED_EVENT, load);
    };
  }, [user?.id]);

  return verified;
}

// Which of these people have a verified phone (for the badge).
export async function loadVerifiedIds(ids) {
  if (!ids?.length) return new Set();
  const { data, error } = await supabase.rpc("phone_verified_ids", { ids });
  if (error) return new Set();
  return new Set((data || []).map((r) => (typeof r === "string" ? r : r.phone_verified_ids)));
}
