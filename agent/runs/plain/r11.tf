data "aws_route53_zone" "main" {
  name = "fanfiction.net"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "fanfiction.net"
  type    = "TXT"
  ttl     = 300
  records = [
    "v=spf1 ip4:50.31.52.242 ip4:173.205.184.0/26 include:_spf.google.com include:email.freshdesk.com include:sendgrid.net include:servers.mcsv.net -allgoogle-site-verification=azVIufmnM70GVsbIzGiT1xm8Au0WPBFf0rtJ-puqSQM",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "fanfiction.net"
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
  name    = "_dmarc.fanfiction.net"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=quarantine; sp=reject; ri=86400; rua=mailto:security@fictionpress.com",
  ]
}
