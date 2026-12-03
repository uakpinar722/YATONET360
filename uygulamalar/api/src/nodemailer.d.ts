// nodemailer kendi tür tanımını taşımaz; yalnız kullanılan bölüm (sms.ts smtpGondericisi).
declare module 'nodemailer' {
  export function createTransport(secenek: object): { sendMail(ileti: object): Promise<unknown> };
}
