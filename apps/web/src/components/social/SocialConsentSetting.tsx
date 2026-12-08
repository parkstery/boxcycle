import { useState } from "react";
import type { useSocialConsent } from "../../hooks/useSocialConsent";
import { socialText as text } from "../../lib/social/socialStrings";

export function SocialConsentSetting({ consent }: { consent: ReturnType<typeof useSocialConsent> }) {
  const [confirm, setConfirm] = useState(false);

  if (confirm && !consent.enabled && !consent.error) {
    return (
      <div className="ride-settings-panel__choice social-consent" role="group" aria-label={text.title}>
        <button type="button" className="social-primary" aria-label={text.ageConfirm} disabled={consent.busy}
          onClick={() => { setConfirm(false); void consent.change(true); }} autoFocus>
          {text.ageConfirmShort}
        </button>
        <button type="button" aria-label={text.cancel} onClick={() => setConfirm(false)}>×</button>
      </div>
    );
  }

  if (!consent.ready && consent.error) {
    return (
      <div className="ride-settings-panel__choice social-consent" role="group" aria-label={text.title}>
        <span className="ride-settings-panel__copy">{text.title}<small role="alert">{text.settingsError}</small></span>
        <button type="button" onClick={consent.retry}>{text.retry}</button>
      </div>
    );
  }

  return (
    <label className="ride-settings-panel__choice social-consent">
      <span className="ride-settings-panel__copy">
        {text.title}
        {consent.error ? <small role="alert">{text.saveErrorShort}</small> : null}
      </span>
      <input type="checkbox" role="switch" aria-label={text.title} aria-description={consent.enabled ? text.offHint : text.onHint}
        checked={consent.enabled} disabled={!consent.ready || consent.busy} onChange={() => {
          if (consent.enabled) void consent.change(false);
          else setConfirm(true);
        }} />
    </label>
  );
}
