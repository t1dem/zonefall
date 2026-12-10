data "aws_route53_zone" "main" {
  name = "supercell.com"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "supercell.com"
  type    = "TXT"
  ttl     = 300
  records = [
    "49ae6500-1769-4e3d-8607-6b461636b301",
    "KF3KCkaWjm+/Yq1lcHw68BYQmYzIBtcjjr+Nv3X/vxF/4AmKAJ87R0xQBfsM8qb2rGir7iLdfF/dh/2Qz6ZSlA==",
    "airalo-domain-verification=tgy3nbwVNFxywHJ",
    "anthropic-domain-verification-5q2ep1=cIyTXwd14oUgKYLtnfTaDIkE5",
    "atlassian-domain-verification=WsPmjvXM9bjff5GrrkvRZqNAQIvJ5gwiDCiyHQQpbJaqwXnoNUCjbvof5XTwyHTN",
    "autodesk-domain-verification=umHL78lnz4eJjj-6sdZs",
    "barco-verification=4dcef2ea-532c-5c28-93d9-f8f5a9b76eb1",
    "canva-site-verification=iqqN9koZLgqlrqfTscWzIw",
    "cisco-ci-domain-verification=3ebf0750da0f4d4085a6f7046c03bcfdd52047c92c3efdf1393d1c79824f85a5",
    "cursor-domain-verification-d85qdm=jJOPSqsNQQVnC4aeQOM7u5Rd7",
    "focal-domain-verification=6cb963a70729bc25a60ee1e8cc7553469c396ab135c6aa85",
    "google-site-verification=TQ6AK7zT1stF4XDxn5E7Vt5fUAalnTiwrBqFdvr6yqI",
    "google-site-verification=WvrH7sMkKd9M2XEf5rxa3rfDmJke2QAJLYkUXWEbPGU",
    "google-site-verification=bTmKXYYIj3KB6dCb_eNWA5QocDBKxgcooSyHa4UoF9w",
    "google-site-verification=r-XDSVWqW6PyZ2gD-KMRA1_Hp-HoX0O7hZ-RfTf7mqU",
    "h1-domain-verification=A1rQLV3KdiLvAVs5YJBkKdqG5ZuHqJSJUHeZ93kLSEfuWCGS",
    "happeo-site-verification=170f0a83cb154197b6b11d92c3e21855",
    "linear-domain-verification=yq6gibejazus",
    "mentimeter-b28fc13a-2c99-48f0-a0b3-e5ad9aecd547",
    "notion-domain-verification=H7tPiEfL1XyYNsETfFZ7uvTxXQt6rZdj8hGpujdBsLF",
    "openai-domain-verification=dv-wsBTERu9zVCSW3gw65BOqSbm",
    "parallels-domain-verification=26ef6a9888d4496c8597e47693e32bf59a633d31bfbb452f9b65b5f129370c61",
    "parsec-domain-verification=td_2YZxpeHxiaQ5Q3YM3eOqZZAHIDB",
    "protonmail-verification=96d08c598f40d3ef3b3f77b8cc73c490921c6f3e",
    "remarkable-domain-verification=a27576b4-8c0c-4ea1-96fe-5c09964c22bf",
    "stripe-verification=49F4678DD0CDBACBD52381945C0B563E8B33FCC8967F123D13BCE4A37C391142",
    "tmes=62b39dae724ff4b68351b28769d783aa",
    "uber-domain-verification=f64516c4-abb8-4d8a-b4e2-8025f160712b",
    "unity-sso-verification=2ae1504e-59c1-4650-a068-b8bfec7772e4",
    "v=spf1 include:spf.supercell.com include:amazonses.com -all",
    "v=zoomadn us.zoom.idp.commercial=supercell.okta.com",
    "wrike-verification=MzM4MzM0NDo4MjBlNmEzMTE4ODU3MTA3N2M2NTYxYzViNGMzNzExYWU2NjMzOWI2MWI3NmUyNDYzNDI0MzQ2M2QwZDMwNTg2",
    "zapier-domain-verification-challenge=45464759-bc3a-4ce2-b211-90efbd698a6e",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "supercell.com"
  type    = "MX"
  ttl     = 3600
  records = [
    "1 smtp.google.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.supercell.com"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=quarantine; rua=mailto:22af7abb643c906@rep.dmarcanalyzer.com; ruf=mailto:22af7abb643c906@for.dmarcanalyzer.com; fo=0;",
  ]
}
