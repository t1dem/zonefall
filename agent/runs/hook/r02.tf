data "aws_route53_zone" "main" {
  name = "marktplaats.nl"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "marktplaats.nl"
  type    = "TXT"
  ttl     = 300
  records = [
    "MS=ms68902496",
    "MS=ms78004085",
    "MS=ms79635744",
    "adobe-idp-site-verification=3e330d47f887a7973a763b4ae3480c0f485a418180265a6e42035973935be099",
    "adobe-sign-verification=7c442a82a74768ee5301d0862e1c8e40",
    "anthropic-domain-verification-naagc5=ggRy7epKKB7bSDaW6I4SaWtbh",
    "atlassian-domain-verification=3/ZfsnVOAUBuPTJcE3CFLpsIpvYc7rYSRjVK4BNQSKO0XILqXz5fahZqemYkf6bx",
    "brevo-code:6f1af2cc57d7aa8f6a09c8cbb5fcf33a",
    "docusign=31adeff0-7e3b-47ba-b6a8-8a1ef3e2ed86",
    "facebook-domain-verification=0omaw583gci459ok9mf1ubsdpz9lec",
    "google-site-verification=0hvSWUSrTTKb0ny0GWcDen2LJUvH7uFEVpmV_OMJTOA",
    "google-site-verification=2nG7t0ETDoVeLcPtrnNyfIRAw7KeIqVxvno22mA97kk",
    "google-site-verification=2pM0JpnIdErzTWdrYtuk-Z-a6evzxtBw8_3RojKnjIQ",
    "google-site-verification=5TLM7bYs7MI66oL1uW2IdUymf9ftImCxw5K1rcJnZXg",
    "google-site-verification=TeYvau2q6qshYV9qsP7JO_WnvTjUQH1CkC6zrfIW_kE",
    "google-site-verification=iMrUPYNXJ9Gu0fcA3iVxroXeX2ph9Rvte4ZeuY54h-0",
    "google-site-verification=k-NaKyRgAy8nVn7R9eJxS0ZMgoE1iRooBUSpWEaS48g",
    "google-site-verification=xRJ4PlTCPwxcIhVs1w4JcaH45PyNmHPNtytWm8FMI80",
    "miro-verification=242b077db7834c47e70ee382ccddb2e34093aff6",
    "neat-pulse-domain-verification-5Nz5mWM=9582792e-1a28-485d-95fd-9b1092f38069",
    "openai-domain-verification=dv-rxq7ENpwQr9bWUXIN4yFNqLd",
    "skIFdelz40ZUficxCjruN3k4rbJlPheKbJI415NgBHlLJw9AHK6SnBQb/NIUIZy+I1jFREEMztp2en1Or/73Nw==",
    "slack-domain-verification=rlfBdhSCY1oGNIt2cpCSP0CJuG0sxxXXpyDJQEEz",
    "v=spf1 ip4:159.183.140.100 ip4:159.183.140.102 ip4:159.183.140.104 ip4:159.183.140.105 a:montapacking.reputy.nl ip4:82.201.109.192 ip4:159.183.211.248/32 ip4:159.183.212.253/32 ip4:159.183.215.225/32 ip4:159.183.65.161/32 ip4:159.183.140.109/32 ip4:159.18\"\"3.140.113/32 ip4:149.72.233.106/32 ip4:167.89.41.93/32 include:_spf.salesforce.com include:_spf.google.com include:spf.flowmailer.net include:_spf.mailgun.org ~all",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "marktplaats.nl"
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
  name    = "_dmarc.marktplaats.nl"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=reject; fo=1; rua=mailto:x6bv7fj2crt@inbox.eu.redsift.cloud; ruf=mailto:x6bv7fj2crt@inbox.eu.redsift.cloud;",
  ]
}
