data "aws_route53_zone" "main" {
  name = "stanford.edu"
}

resource "aws_route53_record" "apex_txt" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "stanford.edu"
  type    = "TXT"
  ttl     = 300
  records = [
    "00D46000000qFgG=1TBVH0000000Ak9",
    "00DVG000007ihZt=1TBVG0000000Ldx",
    "00DVG000007nUP7=1TBVG0000000LkP",
    "00DVG000007pOvX=1TBVG0000000Lqr",
    "00DcY000007nqhN=1TBcY00000007mH",
    "00Ddx000003sGMD=1TBdx0000000F0f",
    "00Ddy000003GfFB=1TBdy0000000Dzl",
    "00Dg0000006IKxz=1TBWG0000000Q49",
    "00Dic0000004dh7=1TBic00000000Cv",
    "00Dic0000004zXx=1TBic00000000Hl",
    "3VCR5VZOJKXDX3AFKS202RQVEDHPD1WB04T0QNAB",
    "482958E678D10FD3AD1F737F78E8519B",
    "6ce2e56c0743c0db12fbb8d03c7359",
    "7A06A26ABB86CDADD0ED6FBF1464DF6B",
    "D4CE65761A88C03EE2E9841BFF6B8AF0",
    "SFMC-6lLIlwvbCaTM80Tq1R1zsnKi9CqM3R6ZPPvoE6sK",
    "Sendinblue-code:bde1f306529e82fd2ccf9857fc09aa98",
    "TAILSCALE-scyG2dkta4GC30jIuPOW",
    "adobe-idp-site-verification=4c872117a60d5c3b7d132914730b3f3e2189c67a217450a2f3bc18a683a98f78",
    "airtable-verification=0a746053a028476f6d1671cbc9016585",
    "airtable-verification=13ac52fb202035dbad35b0ab24e598b4",
    "airtable-verification=22e64691170fba22a576b309bf587b87",
    "airtable-verification=6ae90a183923b17d9f1c76e90e31b4e4",
    "airtable-verification=6deae5f718f685ac8c8c3c37418aafcf",
    "airtable-verification=7cdd67720483f4801fc65d998968476e",
    "airtable-verification=866b719f2d2dab4393f0a7eb83f4d8ba",
    "airtable-verification=94cdd68161a8e41e92cc5dd7abde8eae",
    "airtable-verification=b8f5e3c2468d582f896b4a8f0839dd8a",
    "airtable-verification=bf58597802ed6d32ee6bcb86a575a186",
    "airtable-verification=d28bb41f3c1cb2569170fbdc7758b3e3",
    "amazonses:7IodrIPH40wdjQxliaAOOqSX8rn4q7lSiSvuFZPwUnY=",
    "anthropic-domain-verification-rrhf1p=E3SBrctYaemDvHQIrJbKWafVN",
    "asv=25803dd1d9151993c1ee16a89c67fa2eee97317d3f25d2ece1baf829c9ab7627",
    "asv_domain=3c0fdba17820a84cf2eaf5c0246775e0",
    "atlassian-domain-verification=C9ho3V/RWWifTCqh8sF3L0PI7jVZWAL9dCxVL1gzJvr6SYJCKBQ8nCX38z50vRQ6",
    "autodesk-domain-verification=pXMpLf7JP-86kN9Zt5jI",
    "bluebeam-verification=67www8belw9ml0gclwnde5xr14of7s",
    "brevo-code:033215cd835c1e9ddc21dfb479c54b76",
    "brevo-code:09357c2630559d902817770f34dbf0b1",
    "brevo-code:74c70396a72b1e87fbff9725a20d3a02",
    "brevo-code:97c04c03c676317dbc22a7ee103483a6",
    "bwZknJMLNV1XuaJAyUmKlAFrdZo+p5yDlTNACmDUWhgtyihfJc8oWMnK7hWLreN+ozU3mX91yHHzZx0adJPPPg==",
    "detectify-verification=bc8e96f8fbf64ced057d0f44eff83381",
    "dtm-domain-verification=U4YHHpTmifZuKJsMSf78n0k8thskhr3Adq69T8e8NcM",
    "google-site-verification=1HuKdQQTxv1R8v4dxihLzji-mH23d2KchIeaxsljN6Q",
    "google-site-verification=C6QZVcR4K-mSTqLE_9uVC7twZdys_BRJLLVFwgGIG3E",
    "google-site-verification=JM6F1JtgpITjPAatlXWl2mpzq_zobtnQEwKsbGA0DIk",
    "google-site-verification=XBIgNMnjRT9eOchFldQx7rsHG9ROchX682SfSM0_1lE",
    "google-site-verification=bamHrkKBqpOQ8ouXQe0uFSuvVUFTB_TLju7gSCNq_Qw",
    "google-site-verification=hIsj3ke1PYviQQm1ig-VMAlmA07GWc5vYeh2qJT56OA",
    "google-site-verification=kyvps-t3mjXwz5HBQa7oO40qvObbV8z_B1IoySwe-GY",
    "google-site-verification=n-cl_O68vbC-_UmufTZMmLLQb9wKnuUo-4FPom4m3iA",
    "google-site-verification=p4uNfSaD7rr13xbA1Q1yW6I0DckXOv1ujjc0FQGjGEM",
    "google-site-verification=zwyVSZ2CSXXUndqTu5itEDFvp58bOFVBPAbtrIondBU",
    "h1-domain-verification=aV4vQvSRHvQxGhvdz29L2ozsKDTReL7qKDgdjhPgzA5E7UC6",
    "htBOpqv5il135Xfa09GRiVHY09Xb9qXNj6o5lAfj8gNoBvyyGu5rSb4gvSj9lCUwY1NF0+wL2BO1ZDIcGIpADQ==",
    "jamf-site-verification=YL4ixnZvLipoTrfg2RUwsg",
    "mgverify=c7c142ba8b95199619ad561a75f165ad285c322b3892f9621c083b0293fd0da0",
    "neat-pulse-domain-verification-9X4x1kX=3f8a8c19-1634-41e7-8511-4587459ff713",
    "notion-domain-verification=zGjaM9fWZoGRyOnvaxST0hfeCzfxvxzJnKMTN69sYJw",
    "onetrust-domain-verification=1e6b4a2989b7412499dca24f8188396b",
    "onetrust-domain-verification=2983144927f6450ea12b5557b2080dae",
    "onetrust-domain-verification=8433a91efd67e3c2eacfc75979dd5b42e209042e4a5d4dc96725c6b273ac49de",
    "openai-domain-verification=dv-wVTix4O4ZSdYwFCU3lk1NLi6",
    "pardot604641=4bbe27c356474886816017d9b5aea8f21f2d3c3b651096960379a441342c51fb",
    "pardot884873=1b7cebffc22a290049b6710c0620e741a3f4d3a720196287a95816f9afaa7695",
    "pexip-ms-tenant-domain-verification=3f0ac106-a365-4d3b-9fb9-2a124f04d0b6",
    "remarkable-domain-verification=d359b4b2-89f8-46f3-862a-6008b632497b",
    "samsung-domain-verification=7b810e85-b3d6-4c1c-b33c-44f242e81537",
    "sending_domain1097582=7dcf00de01f5fc8307de59194e0a8b462cbfa2b5e32d35bfc9e5269b93dca7a6",
    "stripe-verification=984c5a4eb98ae34bbaf60c12403c1d8889d4ad02b2dc672232a89b21f905bc20",
    "v=spf1 ip4:171.67.219.64/27 ip4:171.67.224.0/28 ip4:171.67.43.137 ip4:171.67.43.138 ip4:171.67.43.139 ip4:171.67.43.140 ip4:171.67.43.141  include:_spf.google.com include:_spf.qualtrics.com include:icpbounce.com include:spf.protection.outlook.com ip4:148.\"\"163.149.245 ip4:148.163.153.235  ip4:148.163.135.119 ip4:148.163.139.119 ip4:67.231.149.169 ip4:67.231.157.125 ip4:67.231.152.67 ip4:208.84.65.155 ?all",
    "vmware-cloud-verification-2abfb849-6039-461b-aa8b-eee2629dd6e4",
    "wiz-domain-verification=2957e22f41cc73b19d44177ecf39bd1a1926a1e6362011b8f83e65aab5d6ef1a",
  ]
}

resource "aws_route53_record" "mx" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "stanford.edu"
  type    = "MX"
  ttl     = 3600
  records = [
    "10 mxa-00000d07.gslb.pphosted.com.",
    "10 mxb-00000d07.gslb.pphosted.com.",
  ]
}

resource "aws_route53_record" "dmarc" {
  zone_id = data.aws_route53_zone.main.zone_id
  name    = "_dmarc.stanford.edu"
  type    = "TXT"
  ttl     = 3600
  records = [
    "v=DMARC1; p=quarantine; rua=mailto:65cb29d44bd92@ag.dmarcly.com; ruf=mailto:65cb29d44bd92@fo.dmarcly.com;",
  ]
}
