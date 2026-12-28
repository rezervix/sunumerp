/**
 * Yapay Zeka Veri Minimizasyonu ve KVKK Kişisel Veri Maskeleme Yardımcısı (Saf Modül)
 *
 * Dış AI sağlayıcıya gönderimden önce TC kimlik, telefon, e-posta, IBAN ve kart
 * numaralarını maskeler ve metin uzunluğunu güvenli üst sınırda kırpar.
 */

export interface MaskedAiTextResult {
  maskedText: string
  maskedCount: number
}

export function maskPiiForAi(rawText: string | null | undefined, maxLength = 4000): MaskedAiTextResult {
  if (!rawText) return { maskedText: "", maskedCount: 0 }

  let text = String(rawText)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim()

  let maskedCount = 0

  // 1. E-posta adresleri
  text = text.replace(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, () => {
    maskedCount++
    return "[EPOSTA-MASKELENDİ]"
  })

  // 2. Türk IBAN numaraları (TR + 24 hane, boşluklu veya bitişik)
  text = text.replace(/\bTR\s?\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi, () => {
    maskedCount++
    return "[IBAN-MASKELENDİ]"
  })

  // 3. 16 haneli kart numaraları
  text = text.replace(/\b(?:\d{4}[\s-]?){3}\d{4}\b/g, () => {
    maskedCount++
    return "[KART-MASKELENDİ]"
  })

  // 4. Türkiye mobil ve sabit telefon numaraları (+90 / 05xx / 02xx / 03xx / 04xx)
  text = text.replace(
    /(?:\+?90[\s.-]?)?\(?0?[2-5]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g,
    () => {
      maskedCount++
      return "[TELEFON-MASKELENDİ]"
    }
  )

  // 5. 11 haneli TC Kimlik Numaraları
  text = text.replace(/\b[1-9]\d{10}\b/g, () => {
    maskedCount++
    return "[TCKN-MASKELENDİ]"
  })

  if (text.length > maxLength) {
    text = `${text.slice(0, maxLength)}…`
  }

  return { maskedText: text, maskedCount }
}
