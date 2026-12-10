data "aws_route53_zone" "main" {
  name = "psychologytoday.com"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "psychologytoday.com"
  type    = "TXT"
  ttl     = 300
  records = [
    "MS=ms39591051",
    "ahrefs-site-verification_c5eacc8f555523e31dce89e9442b03648fc2b7d2fead535dfe8c7364341ced7a",
    "facebook-domain-verification=zvzd8hbx2rbjjfjniv0zv3jlv8r2lg",
    "google-site-verification=8_DFXIUlkFaRa9nq3ahPGfevCdxMEdkg-0c2T9kA8SM",
    "google-site-verification=G-wasBQCXXJoehIaVW5BsO9VYKt4oqmWGo155wSSakQ",
    "rippling-domain-verification=4d1920958a9eff40",
    "v=spf1 ip4:64.115.237.0/24  include:spf.protection.outlook.com include:mxlogic.net include:servers.mcsv.net include:spf.mandrillapp.com include:email.freshdesk.com ip4:216.250.171.184/28 ip4:65.83.107.192/26 -all",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "psychologytoday.com"
  type    = "MX"
  ttl     = 3600
  records = [
    "10 psychologytoday-com.mail.protection.outlook.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.psychologytoday.com"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1;p=none;pct=100;rua=mailto:admin@psychologytoday.com,mailto:re+jtahk01sryk@dmarc.postmarkapp.com;adkim=r;aspf=r;sp=quarantine;",
  ]
}
