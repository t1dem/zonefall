data "aws_route53_zone" "main" {
  name = "mogujie.com"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "mogujie.com"
  type    = "TXT"
  ttl     = 300
  records = [
    "v=spf1 include:spf.mail.qq.com include:sparkpostmail.com -all",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "mogujie.com"
  type    = "MX"
  ttl     = 3600
  records = [
    "5 mxbiz1.qq.com.",
    "10 mxbiz2.qq.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.mogujie.com"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=quarantine",
  ]
}
