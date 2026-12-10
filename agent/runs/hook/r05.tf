data "aws_route53_zone" "main" {
  name = "lemonde.fr"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "lemonde.fr"
  type    = "TXT"
  ttl     = 300
  records = [
    "00DAP00000MRjsP=1TBAP0000000CHJ",
    "00DAU00000LLlRQ=1TBAU0000000GJJ",
    "00DWx000008KcED=1TBSb0000000Ak9",
    "_globalsign-domain-verification=yRdIt507tQIZyVRXF6VBvVbEIWhqpzJaxh8r1qdSUr",
    "d7o5vwenp6",
    "fastly-domain-delegation-x2kl6p87n3g5b6FDG-79324-2018-04-10",
    "google-site-verification=712IVumgXvK3v6WCyCJVLS6O96hThcw39o84JSN9m_k",
    "jamf-site-verification=zUEgWKIxDl9-X3pb0bIY7A",
    "mandrill_verify.2xFVS2iRdBArj1vR6iXqDw",
    "openai-domain-verification=dv-nQ1ldfkkoDfrWmjKfXdqLG2h",
    "recyclagerecylum=1fd014598415abe7ca04160fccf87442",
    "sendinblue-code:bfdbbdc264502c94bb90794d2a902e50",
    "v=spf1 include:spf1.lemonde.fr include:spf2.lemonde.fr include:_spf.salesforce.com ip4:79.99.32.203 ip4:79.99.32.185 ip4:79.99.32.186 ip4:217.74.103.211 ip4:195.154.80.82 ip4:163.172.55.8 ip4:35.181.34.138 ip4:35.181.85.71 ip4:52.143.135.92 -all",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "lemonde.fr"
  type    = "MX"
  ttl     = 3600
  records = [
    "1 aspmx.l.google.com.",
    "5 alt1.aspmx.l.google.com.",
    "5 alt2.aspmx.l.google.com.",
    "10 alt3.aspmx.l.google.com.",
    "10 alt4.aspmx.l.google.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.lemonde.fr"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=quarantine; sp=quarantine; adkim=r; aspf=r; pct=100; rua=mailto:dmarc.report@lemonde.fr",
  ]
}
