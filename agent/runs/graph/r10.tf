data "aws_route53_zone" "main" {
  name = "coupang.com"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "coupang.com"
  type    = "TXT"
  ttl     = 300
  records = [
    "Dynatrace-site-verification=31b1f705-5069-47c9-9d50-3b3457cbd38e__mljkkd8lfj67lu18jdbsgqif20",
    "_dvf4lc1uq5ces55a1g3jcn86q40vf49",
    "adobe-idp-site-verification=7a86585203ca54b79504376d9d4e00cec1d2b2b6f9cbef8b9622740a9a6346bf",
    "amazonses:Lr76IxiwljC13/Jw5Ekjkzeygv9ChZXSs+3IxImsYXc=",
    "anthropic-domain-verification-9hx2a0=BxIFgt3abt98Mv7vO9326ExA9",
    "apple-domain-verification=f397ynick1uaLdMQ",
    "asv=83b3545fbbdb155c2a32bf440c15b28d",
    "atlassian-domain-verification=H/idItj9WdgZKvBGG4AFfllQVYAWg7oBaLukevAsX913z4MqNDxxKzBalbH7VpwG",
    "atlassian-domain-verification=WPrOaonSTFsNG4Oq33nyVHUhsawbVlueIKajsu2G3UwoasDBGCfJyZQvNszQRlxq",
    "atlassian-domain-verification=jql10Fd1eesSvfQzltucpHSuEeNy1Mm/MSrPmjgV/rlhuNKKE7mEg3CMUSFoo5Rf",
    "autodesk-domain-verification=spfhQurOJHfsAnimBmO9",
    "canva-site-verification=fB7WSDT4yT2Yc_d1XIC-2w",
    "censys-domain-verification=3jhgm-_5jP9t92cOT0z2KquugPQ1oo8NQ1W4ZGqBe5s_",
    "dell-technologies-domain-verification=coupang.com_4d308877-6ac5-4a4f-805c-162313771661_1783149742",
    "docker-verification=1600fa67-7c71-4028-8147-1cf8585ef0e8",
    "docusign=aec34b01-7732-4ba2-a153-d461fccdb582",
    "dtm-domain-verification=i0uU42zVr01EvtoB31JpuPZpsty2afcvmALhUXjhWbU",
    "facebook-domain-verification=79d9o9znq3ngkcagojck8tr1bfuzca",
    "figma-domain-verification=a019a233ffa9bf524301a3b011441f6aa2f1261b5080adcaf684e71bf2ee0565-1758848930",
    "google-site-verification=1r2cFJqMHz5DnnPTMpURsYbwfO78GCoQUoD2UDnl5Og",
    "google-site-verification=9oit7noZiIdrS8LwJzYnzc9oz4Gfz1CFg-K3CN3fsDE",
    "infoblox-domain-mastery=e0f70c830b3c1e5cd070f888ee55e64940b2b6b4293275d7a2aff52e386dce2aa1",
    "jamf-site-verification=IOhvMGXuqBqkbMHkh3z23w",
    "kiro-site-verification=7486cbdc-932c-44b7-bf4d-95b6bb9bab71",
    "neat-pulse-domain-verification-9vKrknN=61b17468-8f7c-478d-8c90-cf590a7e44fb",
    "openai-domain-verification=dv-Z2EaKPhcydkYRCcJwJG0lR4K",
    "tiktok-developers-site-verification=hD7UfbmXKGbKUBeutBswtSUKRX3upS7N",
    "twilio-domain-verification=b70289aa04a139317ef40b0221200b7d",
    "v=DMARC1; coupang.net._report._dmarc.coupang.com",
    "v=DMARC1; coupanginc.com._report._dmarc.coupang.com",
    "v=DMARC1; cpent.com._report._dmarc.coupang.com",
    "v=spf1 include:spf.protection.outlook.com include:_spfblockq.coupang.com include:_spfblocka.toast.com include:_spf-external.coupang.com include:_spfblockw.coupang.com include:%{ir}.%{v}.%{d}.spf.has.pphosted.com -all",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "coupang.com"
  type    = "MX"
  ttl     = 3600
  records = [
    "10 mxa-007ab803.gslb.pphosted.com.",
    "10 mxb-007ab803.gslb.pphosted.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.coupang.com"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=quarantine; fo=1; rua=mailto:dmarc_rua@emaildefense.proofpoint.com; ruf=mailto:dmarc_ruf@emaildefense.proofpoint.com;",
  ]
}
