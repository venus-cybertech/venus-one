-- =============================================================================
-- VENUS ONE: Non-destructive Venus Group Businesses & Services Showcase Schema
-- Target Project: bufogcathoyabdpoghbm
-- Safe migration: creates new table only if not exists; never drops or alters existing data.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.business_divisions (
  id TEXT PRIMARY KEY,
  slug TEXT UNIQUE NOT NULL,
  name TEXT NOT NULL,
  name_mr TEXT,
  short_description TEXT NOT NULL,
  short_description_mr TEXT,
  full_description TEXT,
  image_url TEXT,
  icon_key TEXT NOT NULL DEFAULT 'building_2',
  listed_services JSONB NOT NULL DEFAULT '[]'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 10,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_business_divisions_sort_order
  ON public.business_divisions (sort_order ASC, is_visible DESC);

ALTER TABLE public.business_divisions ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'business_divisions' AND policyname = 'Public read visible business divisions'
  ) THEN
    CREATE POLICY "Public read visible business divisions"
      ON public.business_divisions FOR SELECT
      TO anon, authenticated
      USING (is_visible = true OR public.is_venus_admin());
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE tablename = 'business_divisions' AND policyname = 'Admin manage business divisions'
  ) THEN
    CREATE POLICY "Admin manage business divisions"
      ON public.business_divisions FOR ALL
      TO authenticated
      USING (public.is_venus_admin())
      WITH CHECK (public.is_venus_admin());
  END IF;
END $$;

INSERT INTO public.business_divisions (
  id,
  slug,
  name,
  name_mr,
  short_description,
  short_description_mr,
  full_description,
  image_url,
  icon_key,
  listed_services,
  sort_order,
  is_visible
)
VALUES
  (
    'venus-public-services',
    'venus-public-services',
    'VENUS PUBLIC SERVICES',
    'व्हीनस पब्लिक सर्व्हिसेस',
    'Banking CSP & Life Certificates, PAN & Passport Services, Government Documentation, Business & Tax Compliance, Insurance & Loan Assistance.',
    'बँकिंग CSP आणि जीवन प्रमाणपत्र, पॅन आणि पासपोर्ट सेवा, शासकीय कागदपत्रे, व्यवसाय व कर नोंदणी, विमा व कर्ज सहाय्य.',
    'Authorized citizen facilitation desk providing verified filing across banking CSP accounts, Jeevan Pramaan biometric life certificates, PAN & Passport applications, revenue certificates, business licensing, GST filings, and insurance & loan documentation support.',
    NULL,
    'landmark',
    '[
      {"id":"vps-banking-csp","title":"Banking CSP & Life Certificates","description":"Customer Service Point banking KYC, AePS & digital Jeevan Pramaan biometric filing.","icon_key":"landmark","linked_service_id":"svc-aeps-csp","linked_service_keywords":["banking","csp","aeps","life certificate","jeevan pramaan"],"is_active":true},
      {"id":"vps-life-cert","title":"Jeevan Pramaan Life Certificates","description":"Same-day biometric life certificate submission and PPO verification for pensioners.","icon_key":"file_check","linked_service_id":"svc-jeevan-pramaan","linked_service_keywords":["jeevan pramaan","life certificate","pension"],"is_active":true},
      {"id":"vps-pan-passport","title":"PAN & Passport Services","description":"New, renewal, Tatkal passport assistance and PAN card issuance or corrections.","icon_key":"shield_check","linked_service_id":"svc-passport","linked_service_keywords":["passport","pan"],"is_active":true},
      {"id":"vps-pan-card","title":"PAN Card (New / Correction)","description":"NSDL/UTIITSL PAN new registration, name/DOB correction and reprint filing.","icon_key":"credit_card","linked_service_id":"svc-pan","linked_service_keywords":["pan card","pan"],"is_active":true},
      {"id":"vps-govt-docs","title":"Government Documentation","description":"Income, Domicile, Caste, Driving Licence and citizen e-Governance certificates.","icon_key":"building_2","linked_service_id":"svc-life-cert","linked_service_keywords":["income","domicile","driving","certificate","government"],"is_active":true},
      {"id":"vps-biz-tax","title":"Business & Tax Compliance","description":"Shop Act Licence, Udyam MSME, GST registration and Class 3 Digital Signatures.","icon_key":"briefcase","linked_service_id":"svc-shop-act","linked_service_keywords":["shop act","udyam","gst","business","dsc","signature"],"is_active":true},
      {"id":"vps-insurance-loan","title":"Insurance & Loan Assistance","description":"Documentation preparation and facilitation for motor, health, life cover & MSME loans.","icon_key":"shield_check","linked_service_keywords":["insurance","loan"],"is_active":true}
    ]'::jsonb,
    1,
    true
  ),
  (
    'venus-computer-institute',
    'venus-computer-institute',
    'VENUS COMPUTER & SKILL INSTITUTE',
    'व्हीनस कॉम्प्युटर आणि स्किल इन्स्टिट्यूट',
    'Computer Courses, CCC, Cyber Security, Ethical Hacking, Digital Marketing, Tally, Data Science & AI, Hardware & Networking.',
    'संगणक अभ्यासक्रम, CCC, सायबर सुरक्षा, एथिकल हॅकिंग, डिजिटल मार्केटिंग, Tally, डेटा सायन्स व AI, हार्डवेअर व नेटवर्किंग.',
    'Practical desktop computer lab and career training center offering government-recognized CCC literacy, Tally Prime accounting with GST, Cyber Security & Ethical Hacking fundamentals, Digital Marketing, Data Science & AI, and Hardware & Networking batches.',
    NULL,
    'graduation',
    '[
      {"id":"vci-ccc","title":"CCC & Career Computer Courses","description":"Government-recognized CCC certification, MS Office, and bilingual office automation.","icon_key":"graduation","linked_service_id":"svc-ccc","linked_service_keywords":["ccc","computer","course","tally"],"is_active":true},
      {"id":"vci-tally","title":"Tally Prime with GST","description":"Hands-on accounting, GST billing, TDS returns and inventory management training.","icon_key":"briefcase","linked_service_id":"svc-ccc","linked_service_keywords":["tally","gst","accounting"],"is_active":true},
      {"id":"vci-cyber","title":"Cyber Security & Ethical Hacking","description":"Network defense, vulnerability basics, safe digital practices and security labs.","icon_key":"shield_check","linked_service_keywords":["cyber","hacking","security"],"is_active":true},
      {"id":"vci-digital-mkt","title":"Digital Marketing Training","description":"SEO, Meta & Google campaigns, content planning and analytics skill modules.","icon_key":"megaphone","linked_service_keywords":["digital marketing"],"is_active":true},
      {"id":"vci-data-ai","title":"Data Science & AI","description":"Python data analysis, practical machine learning workflows and AI productivity tools.","icon_key":"cpu","linked_service_keywords":["data science","ai","python"],"is_active":true},
      {"id":"vci-hw-net","title":"Hardware & Networking","description":"PC assembly, OS installation, LAN switching, router setup and troubleshooting.","icon_key":"cctv","linked_service_keywords":["hardware","networking"],"is_active":true}
    ]'::jsonb,
    2,
    true
  ),
  (
    'venus-estore',
    'venus-estore',
    'VENUS E-STORE',
    'व्हीनस ई-स्टोअर',
    'Computers, Laptops, CCTV, Networking Products, Electronics, Accessories and Installation Services.',
    'संगणक, लॅपटॉप, CCTV, नेटवर्किंग उत्पादने, इलेक्ट्रॉनिक्स, अ‍ॅक्सेसरीज आणि इन्स्टॉलेशन सेवा.',
    'Complete IT hardware, surveillance and electronics supply desk for homes, offices, schools and shops—offering branded desktops, business laptops, HD/IP CCTV camera systems, Wi-Fi routers, genuine accessories, and on-site installation support.',
    NULL,
    'shopping_bag',
    '[
      {"id":"ves-computers","title":"Computers & Laptops","description":"New & refurbished business laptops, custom office desktops, SSD & RAM upgrades.","icon_key":"cpu","linked_service_keywords":["computer","laptop"],"is_active":true},
      {"id":"ves-cctv","title":"CCTV & Surveillance Systems","description":"HD & IP security cameras, DVR/NVR setup, mobile view configuration and maintenance.","icon_key":"cctv","linked_service_keywords":["cctv","camera"],"is_active":true},
      {"id":"ves-networking","title":"Networking Products","description":"Dual-band routers, gigabit switches, Cat6 cabling and office Wi-Fi coverage setups.","icon_key":"globe","linked_service_keywords":["networking","router"],"is_active":true},
      {"id":"ves-electronics","title":"Electronics & Accessories","description":"Printers, biometric scanners, UPS backups, keyboards, monitors and genuine cables.","icon_key":"shopping_bag","linked_service_keywords":["electronics","accessories","printer"],"is_active":true},
      {"id":"ves-install","title":"Installation Services","description":"On-site CCTV mounting, office workstation networking and printer driver setup.","icon_key":"briefcase","linked_service_keywords":["installation"],"is_active":true}
    ]'::jsonb,
    3,
    true
  ),
  (
    'venus-healthcare-medical',
    'venus-healthcare-medical',
    'VENUS HEALTHCARE & MEDICAL',
    'व्हीनस हेल्थकेअर अँड मेडिकल',
    'Paramedical Education, Healthcare Services, Medical Equipment and Medical Supplies.',
    'पॅरामेडिकल शिक्षण, आरोग्य सेवा, वैद्यकीय उपकरणे आणि वैद्यकीय साहित्य पुरवठा.',
    'Dedicated healthcare education and clinical supply wing guiding students into paramedical skill programs while supporting local clinics and families with healthcare coordination, diagnostic equipment, and genuine medical supplies.',
    NULL,
    'heart_pulse',
    '[
      {"id":"vhm-paramed","title":"Paramedical Education","description":"Admissions guidance and certified skill tracks for lab technician & clinical assistants.","icon_key":"graduation","linked_service_keywords":["paramedical","education"],"is_active":true},
      {"id":"vhm-services","title":"Healthcare Services","description":"Health camp coordination, preventive screening assistance and patient documentation help.","icon_key":"heart_pulse","linked_service_keywords":["healthcare"],"is_active":true},
      {"id":"vhm-equipment","title":"Medical Equipment","description":"BP monitors, glucometers, nebulizers, pulse oximeters and clinic diagnostic devices.","icon_key":"shield_check","linked_service_keywords":["equipment","medical"],"is_active":true},
      {"id":"vhm-supplies","title":"Medical Supplies","description":"Essential clinical consumables, first-aid kits and home-care hygiene supplies.","icon_key":"shopping_bag","linked_service_keywords":["supplies","medical"],"is_active":true}
    ]'::jsonb,
    4,
    true
  ),
  (
    'venus-digital-solutions',
    'venus-digital-solutions',
    'VENUS DIGITAL SOLUTIONS',
    'व्हीनस डिजिटल सोल्यूशन्स',
    'Digital Marketing, Social Media Management, Website Development, Graphic Design and Branding.',
    'डिजिटल मार्केटिंग, सोशल मीडिया मॅनेजमेंट, वेबसाइट डेव्हलपमेंट, ग्राफिक डिझाइन आणि ब्रँडिंग.',
    'Creative technology and growth studio helping local businesses build strong online presence with responsive websites, social media management, performance marketing campaigns, cohesive brand identities, and print/digital graphics.',
    NULL,
    'megaphone',
    '[
      {"id":"vds-marketing","title":"Digital Marketing","description":"Targeted Google & social ad campaigns, local SEO and lead generation funnels.","icon_key":"megaphone","linked_service_keywords":["digital marketing","seo"],"is_active":true},
      {"id":"vds-social","title":"Social Media Management","description":"Content calendars, reels, festive creatives and page growth across Instagram & Facebook.","icon_key":"globe","linked_service_keywords":["social media"],"is_active":true},
      {"id":"vds-web","title":"Website Development","description":"Responsive business websites, service portals, WhatsApp inquiry integration and hosting.","icon_key":"cpu","linked_service_keywords":["website","web"],"is_active":true},
      {"id":"vds-branding","title":"Graphic Design & Branding","description":"Logos, visiting cards, brochures, flex banners, product packaging and brand kits.","icon_key":"file_check","linked_service_keywords":["graphic","branding","design"],"is_active":true}
    ]'::jsonb,
    5,
    true
  ),
  (
    'venus-properties',
    'venus-properties',
    'VENUS PROPERTIES',
    'व्हीनस प्रॉपर्टीज',
    'Residential and Commercial Properties, Buying, Selling and Rental Assistance.',
    'निवासी आणि व्यावसायिक मालमत्ता, खरेदी, विक्री आणि भाडे सहाय्य.',
    'Transparent property advisory and documentation desk assisting families and business owners with verified residential flats, plots, commercial shops, office rentals, leave-and-license registration, and sale agreement coordination.',
    NULL,
    'building_2',
    '[
      {"id":"vpr-residential","title":"Residential Properties","description":"Verified apartments, independent homes, residential plots and family housing options.","icon_key":"home","linked_service_keywords":["residential","property","home"],"is_active":true},
      {"id":"vpr-commercial","title":"Commercial Properties","description":"Retail shops, office floors, institute spaces and commercial investment properties.","icon_key":"building_2","linked_service_keywords":["commercial","shop"],"is_active":true},
      {"id":"vpr-buysell","title":"Buying & Selling Assistance","description":"Site visits, fair valuation guidance and legal title documentation coordination.","icon_key":"file_check","linked_service_keywords":["buying","selling"],"is_active":true},
      {"id":"vpr-rental","title":"Rental & Leave-License Help","description":"Tenant verification, rental matching and online Leave & License agreement filing.","icon_key":"briefcase","linked_service_keywords":["rental","rent","agreement"],"is_active":true}
    ]'::jsonb,
    6,
    true
  )
ON CONFLICT (id) DO NOTHING;
