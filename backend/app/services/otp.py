"""Envoi des codes OTP par e-mail (aiosmtplib) ou SMS (Twilio / Infobip)."""
from __future__ import annotations

import logging
from email.message import EmailMessage

import aiosmtplib
import httpx

from ..config import settings

log = logging.getLogger("oboros.otp")


async def _send_email(to: str, code: str) -> None:
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = settings.smtp_from, to, "Votre code de vérification Oboros"
    msg.set_content(
        f"Votre code de vérification : {code}\n\n"
        f"Il expire dans {settings.otp_ttl_minutes} minutes. "
        "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message."
    )
    await aiosmtplib.send(
        msg, hostname=settings.smtp_host, port=settings.smtp_port,
        username=settings.smtp_user or None, password=settings.smtp_password or None,
        start_tls=True, timeout=20,
    )


async def _send_sms(to: str, code: str) -> None:
    body = f"Oboros : votre code est {code} (valable {settings.otp_ttl_minutes} min)."
    async with httpx.AsyncClient(timeout=20) as client:
        if settings.sms_provider == "infobip":
            r = await client.post(
                f"https://{settings.infobip_base_url}/sms/2/text/advanced",
                headers={"Authorization": f"App {settings.infobip_api_key}"},
                json={"messages": [{"from": settings.infobip_sender,
                                    "destinations": [{"to": to.lstrip('+')}], "text": body}]},
            )
        else:
            r = await client.post(
                f"https://api.twilio.com/2010-04-01/Accounts/{settings.twilio_account_sid}/Messages.json",
                auth=(settings.twilio_account_sid, settings.twilio_auth_token),
                data={"To": to, "From": settings.twilio_from, "Body": body},
            )
        r.raise_for_status()


async def deliver_otp(channel: str, email: str, phone: str | None, code: str) -> None:
    """Exécuté en tâche de fond : ne bloque pas la réponse HTTP, n'en révèle pas l'échec."""
    try:
        if settings.otp_delivery == "console":
            log.warning("[OTP DEV] canal=%s destinataire=%s code=%s", channel, phone or email, code)
        elif channel == "sms" and phone:
            await _send_sms(phone, code)
        else:
            await _send_email(email, code)
    except Exception:
        log.exception("Échec d'envoi OTP (canal=%s)", channel)
