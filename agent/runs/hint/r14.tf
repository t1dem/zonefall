data "aws_route53_zone" "main" {
  name = "sondakika.com"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "sondakika.com"
  type    = "TXT"
  ttl     = 300
  records = [
    "google-site-verification=06-08-IfdsCn1dwX44dhlt9EvpGGt1g9tsBirxmFnW4",
    "google-site-verification=q0tikPtcJTB6RY4WoF1UTk2bQe253Tx8BrojpoOIRCE",
    "v=spf1 include:mxsspf.sendpulse.com a ip4:212.68.47.20 ip4:78.135.112.70 ip4:212.68.47.237 ip4:163.172.230.209 include:_spf.smtp.com include:_spf.google.com -all",
    "yandex-verification: fb782e5abd92d982",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "sondakika.com"
  type    = "MX"
  ttl     = 3600
  records = [
    "1 aspmx.l.google.com.",
    "5 alt1.aspmx.l.google.com.",
    "5 alt2.aspmx.l.google.com.",
    "10 aspmx2.googlemail.com.",
    "10 aspmx3.googlemail.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.sondakika.com"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=none; rua=mailto:dmarc@yenimedya.com.tr; ruf=mailto:dmarc@yenimedya.com.tr; sp=none; fo=d:s; ri=86400; adkim=r; aspf=r",
  ]
}
