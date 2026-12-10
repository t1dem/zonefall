data "aws_route53_zone" "main" {
  name = "iltalehti.fi"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "iltalehti.fi"
  type    = "TXT"
  ttl     = 300
  records = [
    "Kustannusosakeyhtio Iltalehti",
    "MS=ms36730209",
    "anthropic-domain-verification-xdp58w=Og8yEViAwFVOCFg1uVbIrP1zk",
    "atlassian-domain-verification=twnEHLyV0bT/gdrhmKatpZUV/r0+vZ0tELVyfmiK/YrOX9HY4XDRcdcMODSZH7ap",
    "detectify-verification=143aeb30f954974544b9bae85296af3d",
    "google-site-verification=7Hz2-6sSH_3g204K9Z4JM9T2W8LqMQPNcH0zfol9gIA",
    "google-site-verification=B8xvHkxVPX3FCU-HmwO0AAotswXt7ibiizV-wZ8LEs4",
    "openai-domain-verification=dv-s6pr86cAf80KAeyVbCLrhbfo",
    "v=spf1 include:spf.protection.outlook.com include:_spf.emaileri.fi mx:crmservice.fi include:spf.lianamailer.com include:spf.mailjet.com include:mail.zendesk.com include:sparkpostmail.com -all",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "iltalehti.fi"
  type    = "MX"
  ttl     = 3600
  records = [
    "10 iltalehti-fi.mail.protection.outlook.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.iltalehti.fi"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=none; rua=mailto:dmarc@h8wkjd33.uriports.com; ruf=mailto:dmarc@h8wkjd33.uriports.com; fo=1:d:s",
  ]
}
