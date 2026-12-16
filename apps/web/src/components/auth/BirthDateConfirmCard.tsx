import { useState } from "react";
import { birthDateInputError } from "../../lib/identity/birthDate";
import { AuthGateCard } from "./AuthGateCard";
import "./SignUpNicknameCard.css";

/**
 * 생년월일이 없는 기존 회원에게 한 번 묻는다(Chief 12-16: 가입 시 생년월일 필수).
 * 저장되면 소통 설정의 birthDate 가 채워져 카드가 사라진다. 서버가 만 16세 미만을 거절하면 안내만 보인다.
 */
export function BirthDateConfirmCard({ onSave }: { onSave: (birthDate: string) => Promise<void> }) {
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function confirm() {
    const invalid = birthDateInputError(value);
    if (invalid) {
      setErr(invalid);
      return;
    }
    setBusy(true);
    setErr(null);
    try {
      await onSave(value.trim());
    } catch (e) {
      setErr(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  return (
    <AuthGateCard title="생년월일 확인">
      <form
        className="signup-nickname__form home-country-confirm"
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          void confirm();
        }}
      >
        <input
          className="signup-nickname__input"
          type="date"
          aria-label="생년월일"
          required
          min="1900-01-01"
          max={new Date().toISOString().slice(0, 10)}
          value={value}
          disabled={busy}
          onChange={(ev) => {
            setValue(ev.target.value);
            setErr(null);
          }}
        />
        <p className="signup-nickname__rules signup-nickname__rules--meta home-country-confirm__help">
          만 16세 이상 · 저장 뒤 변경 불가
        </p>
        {err ? (
          <p className="signup-nickname__err" role="alert">
            {err}
          </p>
        ) : null}
        <button type="submit" className="btn primary signup-nickname__submit" disabled={busy} title="Confirm birth date">
          {busy ? "저장 중…" : "확인"}
        </button>
      </form>
    </AuthGateCard>
  );
}
