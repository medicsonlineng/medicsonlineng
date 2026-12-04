import { SiteSectionConst } from "@/lib/constants";

export const DEFAULT_BASIC_SETTINGS = {
  site_name: "MedicsOnline",
  site_title: "Hospital, Doctor & Patient Booking Web + App",
  base_color: "#637DFE",
  secondary_color: "#203499",
  site_logo_dark: "3a79216d-a052-4180-9d0a-30d3f75140cb.webp",
  site_logo: "5311b680-2f5c-4865-9d59-4170d99d2f27.webp",
  site_fav_dark: "3a7f764d-14ff-4868-83cf-7c001e9bcbaa.webp",
  site_fav: "9212c9c9-aa91-45d7-9f46-38d9e5acbe48.webp",
  preloader_image: null as string | null,
  hospital_site_name: "MedicsOnline Hospital",
  hospital_site_title: "Manage Hospital Branches, Doctors & Services",
  hospital_base_color: "#7A5FFF",
  hospital_secondary_color: "#552DD3",
  hospital_site_logo_dark: "4b2b7237-548a-4586-a47a-c9815b172ebb.webp",
  hospital_site_logo: "c5abae14-bb4c-4c2f-b00e-04431d9ebdab.webp",
  hospital_site_fav_dark: "1560af8d-d580-4c5d-9196-bf7e008d4e5e.webp",
  hospital_site_fav: "a9c8538c-e73f-406c-9ac2-586a6ab4ef9a.webp",
  otp_exp_seconds: 3600,
  timezone: "Africa/Lagos",
  web_version: "1.0.0",
  admin_version: "2.5.0",
  user_registration: true,
  secure_password: false,
  agree_policy: false,
  force_ssl: false,
  email_verification: true,
  sms_verification: false,
  email_notification: true,
  push_notification: true,
  kyc_verification: false,
  hospital_registration: true,
  hospital_secure_password: false,
  hospital_agree_policy: false,
  hospital_email_verification: true,
  hospital_sms_verification: false,
  hospital_email_notification: true,
  hospital_push_notification: true,
  hospital_kyc_verification: false,
  mail_config: null as {
    method?: string;
    host?: string;
    port?: string | number;
    encryption?: string;
    username?: string;
    password?: string;
    from?: string;
    mail_address?: string;
    app_name?: string;
  } | null,
  push_notification_config: null as {
    method?: string;
    instance_id?: string;
    primary_key?: string;
  } | null,
  broadcast_config: {
    method: "pusher",
    app_id: "",
    primary_key: "",
    secret_key: "",
    cluster: "ap2",
  } as {
    method?: string;
    app_id?: string;
    primary_key?: string;
    secret_key?: string;
    cluster?: string;
  } | null,
};

export const DEFAULT_SETUP_PAGES = [
  { slug: "home", title: "Home", url: "/", status: true },
  { slug: "find-doctor", title: "Find Doctor", url: "/find-doctor", status: true },
  { slug: "hospital", title: "Hospital", url: "/home/hospital", status: true },
  { slug: "about-us", title: "About Us", url: "/about", status: true },
  { slug: "blog", title: "Blog", url: "/blog", status: true },
  { slug: "contact", title: "Contact", url: "/contact", status: true },
];

export const DEFAULT_LANGUAGES = [
  { name: "English", code: "en", status: true, dir: "ltr" as const },
  { name: "French", code: "fr", status: false, dir: "ltr" as const },
  { name: "Spanish", code: "es", status: false, dir: "ltr" as const },
  { name: "Arabic", code: "ar", status: false, dir: "rtl" as const },
];

export const DEFAULT_SITE_SECTIONS: Record<string, Record<string, unknown>> = {
  [SiteSectionConst.BANNER_SECTION]: {
    image: "cc0e1754-afc5-4e20-b88d-edbeb8108cc5.webp",
    secondary_image: "acc2dbca-aae0-4b48-a025-9955fc7ff810.webp",
    language: {
      en: {
        heading: "Your Health, Our Priority — Book Doctors & Care Online",
        sub_heading:
          "Find trusted hospitals, specialized doctors, diagnostic investigations, and home healthcare services effortlessly in one platform.",
        left_button: "Find Doctor",
        right_button: "Hospital Login",
      },
      ar: {
        heading: "صحتك أولويتنا — احجز الأطباء والرعاية عبر الإنترنت",
        sub_heading:
          "اعثر على مستشفيات موثوقة وأطباء متخصصين وفحوصات تشخيصية وخدمات رعاية منزلية بسهولة في منصة واحدة.",
        left_button: "ابحث عن الطبيب",
        right_button: "تسجيل دخول المستشفى",
      },
      fr: {
        heading: "Votre santé, notre priorité — Réservez des médecins et des soins en ligne",
        sub_heading:
          "Trouvez facilement des hôpitaux de confiance, des médecins spécialisés, des analyses diagnostiques et des soins à domicile sur une seule plateforme.",
        left_button: "Trouver un médecin",
        right_button: "Connexion hôpital",
      },
      es: {
        heading: "Tu salud, nuestra prioridad — Reserva médicos y atención en línea",
        sub_heading:
          "Encuentra hospitales de confianza, médicos especialistas, análisis diagnósticos y servicios de atención domiciliaria sin esfuerzo en una sola plataforma.",
        left_button: "encontrar médico",
        right_button: "Acceso Hospital",
      },
    },
    items: {
      item1: {
        id: "item1",
        image: "location.gif",
        language: {
          en: {
            title: "Multi-Branch Hospitals",
            description: "Discover accredited hospitals and nearby branches with verified departments.",
          },
          ar: {
            title: "مستشفيات متعددة الفروع",
            description: "اكتشف المستشفيات المعتمدة والفروع القريبة ذات الأقسام الموثوقة.",
          },
          fr: {
            title: "Hôpitaux multi-succursales",
            description: "Découvrez des hôpitaux accrédités et des succursales proches avec des départements vérifiés.",
          },
          es: {
            title: "Hospitales multisucursales",
            description: "Descubre hospitales acreditados y sucursales cercanas con departamentos verificados.",
          },
        },
      },
      item2: {
        id: "item2",
        image: "location.gif",
        language: {
          en: {
            title: "Instant Doctor Booking",
            description: "Choose live schedule slots and confirm appointments with cash or online payment.",
          },
          ar: {
            title: "حجز فوري للأطباء",
            description: "اختر المواعيد المتاحة مباشرة وأكد حجوزاتك نقدًا أو عبر الدفع الإلكتروني.",
          },
          fr: {
            title: "Réservation médicale instantanée",
            description: "Choisissez des créneaux en direct et confirmez vos rendez-vous en espèces ou en ligne.",
          },
          es: {
            title: "Reserva médica instantánea",
            description: "Elige horarios disponibles en vivo y confirma citas en efectivo o en línea.",
          },
        },
      },
      item3: {
        id: "item3",
        image: "location.gif",
        language: {
          en: {
            title: "Doorstep Home Services",
            description: "Schedule lab investigations and home sample collection at your preferred shift.",
          },
          ar: {
            title: "خدمات منزلية حتى بابك",
            description: "احجز الفحوصات المخبرية وسحب العينات المنزلي في الفترة التي تناسبك.",
          },
          fr: {
            title: "Services à domicile",
            description: "Planifiez des analyses de laboratoire et le prélèvement à domicile selon votre créneau.",
          },
          es: {
            title: "Servicios a domicilio",
            description: "Programa pruebas de laboratorio y toma de muestras a domicilio en tu turno preferido.",
          },
        },
      },
    },
  },
  [SiteSectionConst.FEATURES_SECTION]: {
    language: {
      en: {
        section_title: "Key Features",
        heading: "Everything Needed for Seamless Patient & Hospital Care",
      },
      ar: {
        section_title: "الميزات الرئيسية",
        heading: "كل ما يلزم لرعاية سلسة للمرضى والمستشفيات",
      },
      fr: {
        section_title: "Fonctionnalités clés",
        heading: "Tout le nécessaire pour des soins fluides des patients et des hôpitaux",
      },
      es: {
        section_title: "Características clave",
        heading: "Todo lo necesario para una atención fluida de pacientes y hospitales",
      },
    },
    items: {
      f1: {
        id: "f1",
        language: {
          en: {
            title: "Verified Specialists",
            details: "Browse qualified doctors across branches and departments with real-time slot capacity.",
          },
          ar: {
            title: "متخصصون معتمدون",
            details: "تصفح الأطباء المؤهلين عبر الفروع والأقسام مع متابعة السعة المتاحة لحظيًا.",
          },
          fr: {
            title: "Spécialistes vérifiés",
            details: "Parcourez des médecins qualifiés par succursale et département avec disponibilité en temps réel.",
          },
          es: {
            title: "Especialistas verificados",
            details: "Explora médicos calificados por sucursal y departamento con capacidad en tiempo real.",
          },
        },
      },
      f2: {
        id: "f2",
        language: {
          en: {
            title: "Flexible Payments",
            details: "Pay online via 10+ global payment gateways or opt for cash payment at the hospital.",
          },
          ar: {
            title: "طرق دفع مرنة",
            details: "ادفع عبر الإنترنت من خلال أكثر من 10 بوابات دفع عالمية أو اختر الدفع نقدًا في المستشفى.",
          },
          fr: {
            title: "Paiements flexibles",
            details: "Payez en ligne via plus de 10 passerelles mondiales ou choisissez le paiement en espèces à l'hôpital.",
          },
          es: {
            title: "Pagos flexibles",
            details: "Paga en línea mediante más de 10 pasarelas globales u opta por pago en efectivo en el hospital.",
          },
        },
      },
      f3: {
        id: "f3",
        language: {
          en: {
            title: "Diagnostic & Home Care",
            details: "Compare investigation prices, health packages, and schedule convenient doorstep collection.",
          },
          ar: {
            title: "التشخيص والرعاية المنزلية",
            details: "قارن أسعار الفحوصات والباقات الصحية وحدد موعد سحب العينات من المنزل بسهولة.",
          },
          fr: {
            title: "Diagnostics et soins à domicile",
            details: "Comparez les tarifs des analyses, les bilans santé et planifiez le prélèvement à domicile.",
          },
          es: {
            title: "Diagnóstico y atención domiciliaria",
            details: "Compara precios de análisis, paquetes de salud y agenda la toma de muestras a domicilio.",
          },
        },
      },
      f4: {
        id: "f4",
        language: {
          en: {
            title: "Dedicated Hospital Portal",
            details: "Hospitals manage branches, doctors, schedules, booking approvals, and earnings withdrawals.",
          },
          ar: {
            title: "بوابة مخصصة للمستشفيات",
            details: "تدير المستشفيات الفروع والأطباء والجداول واعتمادات الحجوزات وسحوبات الأرباح.",
          },
          fr: {
            title: "Portail hôpital dédié",
            details: "Les hôpitaux gèrent leurs succursales, médecins, plannings, réservations et retraits.",
          },
          es: {
            title: "Portal hospitalario dedicado",
            details: "Los hospitales gestionan sucursales, médicos, horarios, aprobaciones y retiros.",
          },
        },
      },
    },
  },
  [SiteSectionConst.SERVICES_SECTION]: {
    language: {
      en: {
        title: "Our Services",
        heading: "Comprehensive Digital Healthcare Services",
        sub_heading: "Connecting patients with hospitals, diagnostics, and emergency care seamlessly.",
      },
      ar: {
        title: "خدماتنا",
        heading: "خدمات رعاية صحية رقمية شاملة",
        sub_heading: "ربط المرضى بالمستشفيات والفحوصات التشخيصية والرعاية الطارئة بسلاسة.",
      },
      fr: {
        title: "Nos services",
        heading: "Services de santé numérique complets",
        sub_heading: "Connecter les patients aux hôpitaux, diagnostics et soins d'urgence en toute fluidité.",
      },
      es: {
        title: "Nuestros servicios",
        heading: "Servicios integrales de salud digital",
        sub_heading: "Conectando pacientes con hospitales, diagnósticos y atención de emergencia sin complicaciones.",
      },
    },
    items: {
      sv1: {
        id: "sv1",
        image: "5e683f82-2f38-400c-9975-96c88cb1f1f9.webp",
        language: {
          en: {
            title: "Doctor Consultation",
            description: "Schedule instant in-person appointments with verified specialists by hospital and branch.",
          },
          ar: {
            title: "استشارة الطبيب",
            description: "احجز مواعيد فورية وجهًا لوجه مع متخصصين معتمدين حسب المستشفى والفرع.",
          },
          fr: {
            title: "Consultation médicale",
            description: "Planifiez des rendez-vous immédiats avec des spécialistes vérifiés par hôpital et succursale.",
          },
          es: {
            title: "Consulta médica",
            description: "Agenda citas presenciales inmediatas con especialistas verificados por hospital y sucursal.",
          },
        },
      },
      sv2: {
        id: "sv2",
        image: "d57db2ea-c1a1-43e6-88d1-c47bd214c497.webp",
        language: {
          en: {
            title: "Lab Investigations",
            description: "Compare transparent regular and discounted offer prices across diagnostic centers.",
          },
          ar: {
            title: "الفحوصات المخبرية",
            description: "قارن الأسعار العادية والخصومات بشفافية عبر مراكز التشخيص المعتمدة.",
          },
          fr: {
            title: "Analyses de laboratoire",
            description: "Comparez en toute transparence les tarifs standards et promotionnels des centres de diagnostic.",
          },
          es: {
            title: "Análisis de laboratorio",
            description: "Compara precios regulares y de oferta con total transparencia en centros diagnósticos.",
          },
        },
      },
      sv3: {
        id: "sv3",
        image: "acc2dbca-aae0-4b48-a025-9955fc7ff810.webp",
        language: {
          en: {
            title: "Health Packages",
            description: "Book bundled preventive checkups for families, seniors, and executive wellness.",
          },
          ar: {
            title: "الباقات الصحية",
            description: "احجز باقات الفحص الوقائي المتكاملة للعائلات وكبار السن والرعاية التنفيذية.",
          },
          fr: {
            title: "Bilans de santé",
            description: "Réservez des bilans préventifs complets pour familles, seniors et dirigeants.",
          },
          es: {
            title: "Paquetes de salud",
            description: "Reserva chequeos preventivos completos para familias, adultos mayores y ejecutivos.",
          },
        },
      },
      sv4: {
        id: "sv4",
        image: "f00d348d-5b1e-4d3f-b5c5-fbd6ca999fa8.webp",
        language: {
          en: {
            title: "Home Sample Collection",
            description: "Convenient morning and evening doorstep lab sample collection without clinic queues.",
          },
          ar: {
            title: "سحب العينات المنزلي",
            description: "خدمة مريحة لسحب العينات المخبرية من منزلك صباحًا ومساءً دون انتظار.",
          },
          fr: {
            title: "Prélèvement à domicile",
            description: "Prélèvement d'analyses pratique matin et soir à votre domicile sans file d'attente.",
          },
          es: {
            title: "Toma de muestras a domicilio",
            description: "Cómoda recolección de muestras por la mañana o tarde sin filas en la clínica.",
          },
        },
      },
    },
  },
  [SiteSectionConst.HOW_ITS_WORK_SECTION]: {
    language: {
      en: {
        section_title: "How It Works",
        heading: "Book Your Appointment in Simple Steps",
      },
      ar: {
        section_title: "كيف يعمل",
        heading: "احجز موعدك في خطوات بسيطة",
      },
      fr: {
        section_title: "Comment ça marche",
        heading: "Réservez votre rendez-vous en quelques étapes",
      },
      es: {
        section_title: "Cómo funciona",
        heading: "Reserva tu cita en simples pasos",
      },
    },
    items: {
      h1: {
        id: "h1",
        language: {
          en: { title: "Create Your Account", description: "Sign up as a patient or register your hospital in seconds." },
          ar: { title: "أنشئ حسابك", description: "سجّل كمريض أو أضف مستشفاك في ثوانٍ." },
          fr: { title: "Créez votre compte", description: "Inscrivez-vous comme patient ou enregistrez votre hôpital en quelques secondes." },
          es: { title: "Crea tu cuenta", description: "Regístrate como paciente o registra tu hospital en segundos." },
        },
      },
      h2: {
        id: "h2",
        language: {
          en: { title: "Search Doctor or Service", description: "Filter by hospital, branch, department, specialty, or doctor name." },
          ar: { title: "ابحث عن طبيب أو خدمة", description: "صفِّ حسب المستشفى أو الفرع أو القسم أو التخصص أو اسم الطبيب." },
          fr: { title: "Rechercher un médecin ou service", description: "Filtrez par hôpital, succursale, département, spécialité ou nom." },
          es: { title: "Buscar médico o servicio", description: "Filtra por hospital, sucursal, departamento, especialidad o nombre." },
        },
      },
      h3: {
        id: "h3",
        language: {
          en: { title: "Select Available Schedule", description: "Pick an open weekday slot with live remaining patient capacity." },
          ar: { title: "اختر الموعد المتاح", description: "اختر فترة متاحة خلال الأسبوع مع عرض عدد الحجوزات المتبقية مباشرًة." },
          fr: { title: "Choisir un créneau disponible", description: "Sélectionnez un créneau ouvert avec capacité restante en temps réel." },
          es: { title: "Seleccionar horario disponible", description: "Elige un turno abierto con cupo disponible en tiempo real." },
        },
      },
      h4: {
        id: "h4",
        language: {
          en: { title: "Enter Patient Details", description: "Fill in patient info, visit type, and optional notes for the doctor." },
          ar: { title: "أدخل بيانات المريض", description: "املأ بيانات المريض ونوع الزيارة وأي ملاحظات اختيارية للطبيب." },
          fr: { title: "Saisir les informations patient", description: "Renseignez le profil, le type de visite et d'éventuelles notes." },
          es: { title: "Ingresar datos del paciente", description: "Completa los datos, tipo de visita y notas opcionales para el médico." },
        },
      },
      h5: {
        id: "h5",
        language: {
          en: { title: "Choose Payment Method", description: "Confirm using cash at visit or instant online gateway checkout." },
          ar: { title: "اختر طريقة الدفع", description: "أكّد الحجز نقدًا عند الزيارة أو عبر الدفع الإلكتروني الفوري." },
          fr: { title: "Choisir le paiement", description: "Confirmez en espèces sur place ou par paiement en ligne sécurisé." },
          es: { title: "Elegir método de pago", description: "Confirma en efectivo al visitar o mediante pago en línea inmediato." },
        },
      },
      h6: {
        id: "h6",
        language: {
          en: { title: "Track & Visit", description: "Receive instant booking confirmation and track status in your dashboard." },
          ar: { title: "تابع موعدك وزُر الطبيب", description: "احصل على تأكيد فوري وتابع حالة الحجز من لوحة التحكم." },
          fr: { title: "Suivez et consultez", description: "Recevez une confirmation immédiate et suivez le statut dans votre espace." },
          es: { title: "Seguimiento y consulta", description: "Recibe confirmación instantánea y sigue el estado desde tu panel." },
        },
      },
    },
  },
  [SiteSectionConst.STATISTICS]: {
    language: {
      en: {
        title: "Our Impact",
        heading: "Trusted Healthcare Numbers",
      },
      ar: {
        title: "أثرنا",
        heading: "أرقام رعاية صحية موثوقة",
      },
      fr: {
        title: "Notre impact",
        heading: "Des chiffres de santé fiables",
      },
      es: {
        title: "Nuestro impacto",
        heading: "Cifras de salud confiables",
      },
    },
    items: {
      s1: {
        id: "s1",
        language: {
          en: { item_counter_value: "10+", item_title: "Hospitals", item_description: "Verified partner hospitals" },
          ar: { item_counter_value: "10+", item_title: "المستشفيات", item_description: "مستشفيات شريكة معتمدة" },
          fr: { item_counter_value: "10+", item_title: "Hôpitaux", item_description: "Hôpitaux partenaires vérifiés" },
          es: { item_counter_value: "10+", item_title: "Hospitales", item_description: "Hospitales asociados verificados" },
        },
      },
      s2: {
        id: "s2",
        language: {
          en: { item_counter_value: "50+", item_title: "Branches", item_description: "Active city branches" },
          ar: { item_counter_value: "50+", item_title: "الفروع", item_description: "فروع نشطة في المدن" },
          fr: { item_counter_value: "50+", item_title: "Succursales", item_description: "Succursales actives en ville" },
          es: { item_counter_value: "50+", item_title: "Sucursales", item_description: "Sucursales activas en la ciudad" },
        },
      },
      s3: {
        id: "s3",
        language: {
          en: { item_counter_value: "200+", item_title: "Doctors", item_description: "Specialist physicians" },
          ar: { item_counter_value: "200+", item_title: "الأطباء", item_description: "أطباء متخصصون" },
          fr: { item_counter_value: "200+", item_title: "Médecins", item_description: "Médecins spécialistes" },
          es: { item_counter_value: "200+", item_title: "Médicos", item_description: "Médicos especialistas" },
        },
      },
      s4: {
        id: "s4",
        language: {
          en: { item_counter_value: "1000+", item_title: "Bookings", item_description: "Completed appointments" },
          ar: { item_counter_value: "1000+", item_title: "الحجوزات", item_description: "مواعيد طبية مكتملة" },
          fr: { item_counter_value: "1000+", item_title: "Réservations", item_description: "Rendez-vous honorés" },
          es: { item_counter_value: "1000+", item_title: "Reservas", item_description: "Citas completadas" },
        },
      },
    },
  },
  [SiteSectionConst.DOWNLOAD_APP_SECTION]: {
    image: "500423a8-74c9-46e6-83ec-3d336f9e3dc5.webp",
    language: {
      en: {
        section_title: "Download App",
        heading: "Healthcare in Your Pocket",
        sub_heading: "Book doctors, manage schedules, and track hospital visits anytime on Android and iOS.",
      },
      ar: {
        section_title: "تحميل التطبيق",
        heading: "الرعاية الصحية في متناول يدك",
        sub_heading: "احجز الأطباء وأدر المواعيد وتابع زياراتك للمستشفى في أي وقت على أندرويد وiOS.",
      },
      fr: {
        section_title: "Télécharger l'application",
        heading: "La santé dans votre poche",
        sub_heading: "Réservez des médecins, gérez vos rendez-vous et suivez vos visites sur Android et iOS.",
      },
      es: {
        section_title: "Descargar aplicación",
        heading: "La salud en tu bolsillo",
        sub_heading: "Reserva médicos, gestiona horarios y sigue tus visitas hospitalarias en Android e iOS.",
      },
    },
    items: {
      d1: {
        id: "d1",
        image: "81085ca3-2dae-49ff-9e28-79c8f3279369.webp",
        link: "https://play.google.com",
        icon: "fab fa-google-play",
        language: {
          en: { item_title: "Get It On", item_heading: "Google Play" },
          ar: { item_title: "احصل عليه من", item_heading: "Google Play" },
          fr: { item_title: "Disponible sur", item_heading: "Google Play" },
          es: { item_title: "Disponible en", item_heading: "Google Play" },
        },
      },
      d2: {
        id: "d2",
        image: "b787183e-c0f7-4f6a-9b07-16d2ae89ab6b.webp",
        link: "https://www.apple.com/app-store/",
        icon: "fab fa-apple",
        language: {
          en: { item_title: "Download on the", item_heading: "App Store" },
          ar: { item_title: "حمّل من", item_heading: "App Store" },
          fr: { item_title: "Télécharger dans", item_heading: "App Store" },
          es: { item_title: "Descárgalo en", item_heading: "App Store" },
        },
      },
    },
  },
  [SiteSectionConst.ABOUT_US_SECTION]: {
    image: "f00d348d-5b1e-4d3f-b5c5-fbd6ca999fa8.webp",
    language: {
      en: {
        title: "About Us",
        heading: "Modernizing Hospital & Patient Appointments",
        sub_heading: "MedicsOnline bridges hospitals, specialists, diagnostic labs, and patients on one unified digital healthcare booking platform.",
      },
      ar: {
        title: "معلومات عنا",
        heading: "تحديث حجوزات المستشفيات والمرضى",
        sub_heading: "تربط MedicsOnline المستشفيات والأطباء المتخصصين ومختبرات التشخيص والمرضى في منصة حجز رعاية صحية رقمية موحدة.",
      },
      fr: {
        title: "À propos de nous",
        heading: "Moderniser les rendez-vous médicaux et hospitaliers",
        sub_heading: "MedicsOnline réunit hôpitaux, spécialistes, laboratoires et patients sur une plateforme numérique unifiée.",
      },
      es: {
        title: "Sobre nosotros",
        heading: "Modernizando citas médicas y hospitalarias",
        sub_heading: "MedicsOnline conecta hospitales, especialistas, laboratorios y pacientes en una plataforma digital unificada.",
      },
    },
    items: {
      a1: {
        id: "a1",
        language: {
          en: { title: "Real-time doctor schedules with automatic slot capacity limits" },
          ar: { title: "جداول أطباء لحظية مع ضبط تلقائي لسعة المواعيد" },
          fr: { title: "Plannings médicaux en temps réel avec gestion automatique des places" },
          es: { title: "Horarios médicos en tiempo real con límites automáticos de cupos" },
        },
      },
      a2: {
        id: "a2",
        language: {
          en: { title: "Multi-branch hospital & department directory" },
          ar: { title: "دليل المستشفيات متعددة الفروع والأقسام" },
          fr: { title: "Annuaire d'hôpitaux multi-succursales et départements" },
          es: { title: "Directorio de hospitales multisucursales y departamentos" },
        },
      },
      a3: {
        id: "a3",
        language: {
          en: { title: "Transparent investigation pricing & health packages" },
          ar: { title: "تسعير شفاف للفحوصات والباقات الصحية" },
          fr: { title: "Tarifs transparents d'analyses et bilans de santé" },
          es: { title: "Precios transparentes de análisis y paquetes de salud" },
        },
      },
      a4: {
        id: "a4",
        language: {
          en: { title: "Secure online checkout & KYC-verified hospital partners" },
          ar: { title: "دفع إلكتروني آمن ومستشفيات شريكة موثقة" },
          fr: { title: "Paiement en ligne sécurisé et hôpitaux partenaires vérifiés" },
          es: { title: "Pago en línea seguro y hospitales asociados verificados" },
        },
      },
    },
  },
  [SiteSectionConst.FAQ_SECTION]: {
    language: {
      en: { title: "FAQ", heading: "Frequently Asked Questions" },
      ar: { title: "الأسئلة الشائعة", heading: "الأسئلة المتكررة" },
      fr: { title: "FAQ", heading: "Questions fréquemment posées" },
      es: { title: "FAQ", heading: "Preguntas frecuentes" },
    },
    items: {
      q1: {
        id: "q1",
        status: 1,
        language: {
          en: { question: "How do I book a doctor appointment?", answer: "Visit Find Doctor, filter by hospital, branch, or department, choose a doctor and available schedule date, and confirm with cash or online payment." },
          ar: { question: "كيف أحجز موعدًا مع طبيب؟", answer: "زر صفحة ابحث عن الطبيب، واختر المستشفى أو الفرع أو القسم والطبيب والموعد المتاح، ثم أكد نقدًا أو عبر الدفع الإلكتروني." },
          fr: { question: "Comment prendre rendez-vous avec un médecin ?", answer: "Rendez-vous sur Trouver un médecin, filtrez par hôpital, succursale ou département, choisissez un créneau et confirmez en espèces ou en ligne." },
          es: { question: "¿Cómo reservo una cita médica?", answer: "Visita Encontrar médico, filtra por hospital, sucursal o departamento, elige médico y fecha disponible y confirma en efectivo o en línea." },
        },
      },
      q2: {
        id: "q2",
        status: 1,
        language: {
          en: { question: "Can hospitals join MedicsOnline?", answer: "Yes, hospitals can register on the Hospital Portal, complete KYC verification, and immediately manage branches, doctors, schedules, investigations, and payouts." },
          ar: { question: "هل يمكن للمستشفيات الانضمام إلى MedicsOnline؟", answer: "نعم، يمكن للمستشفيات التسجيل عبر بوابة المستشفيات وإكمال التوثيق لإدارة الفروع والأطباء والجداول والمدفوعات فورًا." },
          fr: { question: "Les hôpitaux peuvent-ils rejoindre MedicsOnline ?", answer: "Oui, les hôpitaux peuvent s'inscrire via le portail hôpital, valider leur KYC et gérer succursales, médecins, plannings et paiements." },
          es: { question: "¿Pueden unirse hospitales a MedicsOnline?", answer: "Sí, los hospitales pueden registrarse en el Portal Hospitalario, completar la verificación KYC y gestionar sucursales, médicos y pagos." },
        },
      },
      q3: {
        id: "q3",
        status: 1,
        language: {
          en: { question: "Are home lab collection services available?", answer: "Yes, select Home Service from the homepage to book eligible investigations for morning or evening doorstep collection." },
          ar: { question: "هل تتوفر خدمات سحب العينات المخبرية في المنزل؟", answer: "نعم، اختر الخدمة المنزلية لحجز الفحوصات المؤهلة في الفترة الصباحية أو المسائية." },
          fr: { question: "Les prélèvements à domicile sont-ils disponibles ?", answer: "Oui, sélectionnez Services à domicile pour réserver un prélèvement le matin ou le soir chez vous." },
          es: { question: "¿Están disponibles los servicios de laboratorio a domicilio?", answer: "Sí, selecciona Servicio a domicilio para reservar análisis en horario matutino o vespertino en tu hogar." },
        },
      },
      q4: {
        id: "q4",
        status: 1,
        language: {
          en: { question: "What payment methods are supported?", answer: "Both Cash at Hospital and online gateways including Stripe, PayPal, Flutterwave, Razorpay, Paystack, SSLCommerz, CoinGate, and QRPay are supported." },
          ar: { question: "ما وسائل الدفع المدعومة؟", answer: "ندعم الدفع نقدًا في المستشفى وبوابات الدفع الإلكتروني مثل Stripe وPayPal وFlutterwave وRazorpay وPaystack وSSLCommerz وغيرها." },
          fr: { question: "Quels moyens de paiement sont acceptés ?", answer: "Le paiement en espèces à l'hôpital ainsi que Stripe, PayPal, Flutterwave, Razorpay, Paystack, SSLCommerz, CoinGate et QRPay sont pris en charge." },
          es: { question: "¿Qué métodos de pago se admiten?", answer: "Se admiten pago en efectivo en el hospital y pasarelas como Stripe, PayPal, Flutterwave, Razorpay, Paystack, SSLCommerz, CoinGate y QRPay." },
        },
      },
    },
  },
  [SiteSectionConst.CLIENT_FEEDBACK_SECTION]: {
    language: {
      en: {
        title: "Client Feedback",
        heading: "What Our Patients & Hospitals Say",
        sub_heading: "Real feedback from families and partner clinics relying on MedicsOnline every day.",
      },
      ar: {
        title: "آراء العملاء",
        heading: "ماذا يقول مرضانا والمستشفيات الشريكة",
        sub_heading: "تقييمات حقيقية من العائلات والعيادات التي تعتمد على MedicsOnline يوميًا.",
      },
      fr: {
        title: "Avis clients",
        heading: "Ce que disent nos patients et hôpitaux",
        sub_heading: "Des retours authentiques de familles et cliniques partenaires utilisant MedicsOnline chaque jour.",
      },
      es: {
        title: "Opiniones de clientes",
        heading: "Lo que dicen nuestros pacientes y hospitales",
        sub_heading: "Testimonios reales de familias y clínicas asociadas que confían en MedicsOnline cada día.",
      },
    },
    items: {
      c1: {
        id: "c1",
        image: "04e25f07-4010-4ea8-b59b-4181d7527668.webp",
        name: "Amaka Okafor",
        designation: "Patient",
        star: 5,
        language: {
          en: { name: "Amaka Okafor", designation: "Patient", comment: "Booking a specialist took less than two minutes and I knew the exact slot availability immediately." },
          ar: { name: "Amaka Okafor", designation: "مريضة", comment: "استغرق حجز طبيب متخصص أقل من دقيقتين وعرفت المواعيد المتاحة بدقة فورًا." },
          fr: { name: "Amaka Okafor", designation: "Patiente", comment: "Prendre rendez-vous avec un spécialiste a pris moins de deux minutes avec disponibilité immédiate." },
          es: { name: "Amaka Okafor", designation: "Paciente", comment: "Reservar con un especialista tomó menos de dos minutos y vi la disponibilidad exacta al instante." },
        },
      },
      c2: {
        id: "c2",
        image: "6e4f4c9d-6917-4ed4-a2a1-f785e8d22955.webp",
        name: "Tunde Adeyemi",
        designation: "Hospital Director",
        star: 5,
        language: {
          en: { name: "Tunde Adeyemi", designation: "Hospital Director", comment: "Managing all four of our branches, departments, doctor schedules, and payout logs in one portal is effortless." },
          ar: { name: "Tunde Adeyemi", designation: "مدير مستشفى", comment: "إدارة جميع فروعنا الأربعة والأقسام وجداول الأطباء وسجلات المدفوعات في بوابة واحدة أصبحت في غاية السهولة." },
          fr: { name: "Tunde Adeyemi", designation: "Directeur d'hôpital", comment: "Gérer nos quatre succursales, départements, plannings et paiements sur un seul portail est très simple." },
          es: { name: "Tunde Adeyemi", designation: "Director de hospital", comment: "Gestionar nuestras cuatro sucursales, departamentos, horarios y pagos en un solo portal es sencillo." },
        },
      },
      c3: {
        id: "c3",
        image: "7c25c619-f88f-4ab6-8be0-0f379ca37ccc.webp",
        name: "Zainab Bello",
        designation: "Patient",
        star: 5,
        language: {
          en: { name: "Zainab Bello", designation: "Patient", comment: "Home blood test booking saved my parents an entire trip to the clinic." },
          ar: { name: "Zainab Bello", designation: "مريضة", comment: "حجز فحص الدم المنزلي وفّر على والديّ عناء الذهاب إلى العيادة." },
          fr: { name: "Zainab Bello", designation: "Patiente", comment: "La prise de sang à domicile a évité à mes parents tout un déplacement à la clinique." },
          es: { name: "Zainab Bello", designation: "Paciente", comment: "La reserva de análisis de sangre a domicilio les ahorró a mis padres el viaje a la clínica." },
        },
      },
    },
  },
  [SiteSectionConst.CONTACT_SECTION]: {
    schedules: [{ schedule: "Monday - Friday: 9:00 AM - 6:00 PM" }],
    phone: "+1 (234) 567-8900",
    address: "1234 Health Avenue, Suite 507, Cityname, Country",
    email: "support@medicsonline.com",
    map_url: "https://maps.google.com/maps?q=Lagos,Nigeria&t=&z=13&ie=UTF8&iwloc=&output=embed",
    language: {
      en: {
        title: "Get in Touch",
        description: "Have a question about bookings, hospital onboarding, or support? Send us a message anytime.",
      },
      ar: {
        title: "تواصل معنا",
        description: "هل لديك سؤال حول الحجوزات أو انضمام المستشفيات أو الدعم؟ أرسل لنا رسالة في أي وقت.",
      },
      fr: {
        title: "Contactez-nous",
        description: "Une question sur les réservations, l'inscription d'un hôpital ou l'assistance ? Écrivez-nous à tout moment.",
      },
      es: {
        title: "Ponte en contacto",
        description: "¿Tienes preguntas sobre reservas, registro de hospitales o soporte? Envíanos un mensaje.",
      },
    },
  },
  [SiteSectionConst.BLOG_SECTION]: {
    language: {
      en: { title: "Latest Blog", heading: "Healthcare Insights & Guides" },
      ar: { title: "أحدث المقالات", heading: "إرشادات ورؤى الرعاية الصحية" },
      fr: { title: "Derniers articles", heading: "Conseils et guides de santé" },
      es: { title: "Último blog", heading: "Guías y perspectivas de salud" },
    },
  },
  [SiteSectionConst.FOOTER_SECTION]: {
    contact: {
      language: {
        en: {
          contact_desc:
            "MedicsOnline connects patients with accredited hospitals, verified doctors, diagnostic investigations, and doorstep home care services.",
        },
        ar: {
          contact_desc:
            "تربط MedicsOnline المرضى بالمستشفيات المعتمدة والأطباء الموثوقين والفحوصات التشخيصية وخدمات الرعاية المنزلية.",
        },
        fr: {
          contact_desc:
            "MedicsOnline connecte les patients aux hôpitaux accrédités, médecins vérifiés, analyses diagnostiques et soins à domicile.",
        },
        es: {
          contact_desc:
            "MedicsOnline conecta a los pacientes con hospitales acreditados, médicos verificados, análisis diagnósticos y atención domiciliaria.",
        },
      },
      social_links: [
        { icon: "fab fa-linkedin-in", link: "https://linkedin.com" },
        { icon: "fab fa-instagram", link: "https://instagram.com" },
        { icon: "fab fa-twitter", link: "https://twitter.com" },
        { icon: "fab fa-facebook-f", link: "https://facebook.com" },
      ],
    },
  },
  [SiteSectionConst.VENDOR_BANNER_SECTION]: {
    image: "3d1375a7-4f0e-4469-b7dd-f28053cb0f16.webp",
    language: {
      en: {
        heading: "Grow Your Hospital Digitally with MedicsOnline",
        sub_heading: "Manage multi-branch departments, doctor schedules, home diagnostic requests, online earnings, and instant payout tracking.",
        button: "Hospital Login",
      },
      ar: {
        heading: "طوّر مستشفاك رقميًا مع MedicsOnline",
        sub_heading: "أدر الأقسام متعددة الفروع وجداول الأطباء وطلبات الفحص المنزلي والأرباح وتتبع السحوبات بسهولة.",
        button: "تسجيل دخول المستشفى",
      },
      fr: {
        heading: "Développez votre hôpital en ligne avec MedicsOnline",
        sub_heading: "Gérez vos succursales, plannings médicaux, demandes à domicile, revenus et retraits en un clic.",
        button: "Connexion hôpital",
      },
      es: {
        heading: "Impulsa tu hospital digitalmente con MedicsOnline",
        sub_heading: "Gestiona sucursales, horarios médicos, servicios a domicilio, ingresos en línea y retiros.",
        button: "Acceso Hospital",
      },
    },
  },
  [SiteSectionConst.VENDOR_FEATURES_SECTION]: {
    language: {
      en: {
        section_title: "Hospital Features",
        heading: "Powerful Tools Built for Modern Hospitals",
        description: "Streamline front-desk booking requests, doctor availability, and hospital revenue in one portal.",
      },
      ar: {
        section_title: "مزايا المستشفيات",
        heading: "أدوات متقدمة مصممة للمستشفيات الحديثة",
        description: "نظّم طلبات الحجز وجداول الأطباء وإيرادات المستشفى في بوابة واحدة.",
      },
      fr: {
        section_title: "Atouts hôpitaux",
        heading: "Des outils puissants pour les hôpitaux modernes",
        description: "Simplifiez les demandes de rendez-vous, disponibilités médicales et revenus en un seul portail.",
      },
      es: {
        section_title: "Funciones hospitalarias",
        heading: "Herramientas potentes para hospitales modernos",
        description: "Centraliza reservas, disponibilidad médica e ingresos del hospital en un solo portal.",
      },
    },
    items: {
      hf1: {
        id: "hf1",
        language: {
          en: { title: "Branch & Department Control" },
          ar: { title: "إدارة الفروع والأقسام" },
          fr: { title: "Contrôle des succursales et services" },
          es: { title: "Control de sucursales y departamentos" },
        },
        detailsItem: {
          d1: {
            id: "d1",
            language: {
              en: { details: "Add unlimited branches and map multiple departments per branch." },
              ar: { details: "أضف عددًا غير محدود من الفروع واربط عدة أقسام بكل فرع." },
              fr: { details: "Ajoutez des succursales illimitées et associez plusieurs départements." },
              es: { details: "Agrega sucursales ilimitadas y asigna múltiples departamentos por sede." },
            },
          },
          d2: {
            id: "d2",
            language: {
              en: { details: "Toggle active or freeze status instantly without deleting records." },
              ar: { details: "بدّل حالة التفعيل أو التجميد فورًا دون حذف السجلات." },
              fr: { details: "Activez ou suspendez instantanément sans supprimer les dossiers." },
              es: { details: "Activa o suspende registros al instante sin eliminarlos." },
            },
          },
        },
      },
      hf2: {
        id: "hf2",
        language: {
          en: { title: "Doctor Schedule & Capacity Engine" },
          ar: { title: "محرك جداول الأطباء والسعة" },
          fr: { title: "Moteur de planning et capacité médicale" },
          es: { title: "Motor de horarios y capacidad médica" },
        },
        detailsItem: {
          d1: {
            id: "d1",
            language: {
              en: { details: "Configure weekday off-days, shift windows, and maximum patient caps." },
              ar: { details: "حدّد أيام الإجازة الأسبوعية وفترات العمل والحد الأقصى للمرضى." },
              fr: { details: "Configurez jours de repos, créneaux horaires et quotas patients." },
              es: { details: "Configura días libres, franjas horarias y límite máximo de pacientes." },
            },
          },
          d2: {
            id: "d2",
            language: {
              en: { details: "Real-time booking availability updates automatically per date." },
              ar: { details: "تتحدث إتاحة الحجز تلقائيًا وبشكل لحظي حسب التاريخ." },
              fr: { details: "La disponibilité des créneaux se met à jour automatiquement par date." },
              es: { details: "La disponibilidad de reservas se actualiza automáticamente por fecha." },
            },
          },
        },
      },
      hf3: {
        id: "hf3",
        language: {
          en: { title: "Dual Online & Offline Wallets" },
          ar: { title: "محافظ مزدوجة للدفع الإلكتروني والنقدي" },
          fr: { title: "Portefeuilles en ligne et hors ligne" },
          es: { title: "Billeteras dobles en línea y efectivo" },
        },
        detailsItem: {
          d1: {
            id: "d1",
            language: {
              en: { details: "Track online booking revenue and cash/home-service collections separately." },
              ar: { details: "تتبّع إيرادات الحجز الإلكتروني والتحصيلات النقدية والمنزلية بشكل منفصل." },
              fr: { details: "Suivez séparément les revenus en ligne et les encaissements en espèces." },
              es: { details: "Controla por separado ingresos en línea y cobros en efectivo o a domicilio." },
            },
          },
          d2: {
            id: "d2",
            language: {
              en: { details: "Request manual payouts directly from your online earnings wallet." },
              ar: { details: "اطلب سحوبات الأرباح مباشرة من محفظة الأرباح الإلكترونية." },
              fr: { details: "Demandez des retraits manuels directement depuis votre portefeuille en ligne." },
              es: { details: "Solicita retiros directamente desde tu billetera de ingresos en línea." },
            },
          },
        },
      },
      hf4: {
        id: "hf4",
        language: {
          en: { title: "Diagnostics & Health Packages" },
          ar: { title: "الفحوصات والباقات الصحية" },
          fr: { title: "Diagnostics et bilans santé" },
          es: { title: "Diagnósticos y paquetes de salud" },
        },
        detailsItem: {
          d1: {
            id: "d1",
            language: {
              en: { details: "Publish regular and discounted offer prices for investigations and packages." },
              ar: { details: "انشر الأسعار العادية وأسعار العروض للفحوصات والباقات." },
              fr: { details: "Publiez tarifs standards et remises pour analyses et bilans." },
              es: { details: "Publica precios regulares y promocionales para análisis y paquetes." },
            },
          },
          d2: {
            id: "d2",
            language: {
              en: { details: "Tag investigations for doorstep Home Service booking." },
              ar: { details: "خصّص الفحوصات المتاحة للحجز ضمن الخدمة المنزلية." },
              fr: { details: "Activez les analyses éligibles à la réservation à domicile." },
              es: { details: "Habilita análisis para reservas de servicio a domicilio." },
            },
          },
        },
      },
    },
  },
  [SiteSectionConst.VENDOR_REQUIREMENTS_SECTION]: {
    language: {
      en: {
        title: "Requirements",
        heading: "What You Need to Register Your Hospital",
        sub_heading: "Simple KYC onboarding keeps patients confident in every listed facility.",
      },
      ar: {
        title: "المتطلبات",
        heading: "ما تحتاجه لتسجيل مستشفاك",
        sub_heading: "إجراءات التوثيق البسيطة تعزّز ثقة المرضى في كل منشأة طبية.",
      },
      fr: {
        title: "Prérequis",
        heading: "Ce qu'il faut pour inscrire votre hôpital",
        sub_heading: "Une vérification KYC simple garantit la confiance des patients.",
      },
      es: {
        title: "Requisitos",
        heading: "Qué necesitas para registrar tu hospital",
        sub_heading: "La verificación KYC sencilla brinda confianza a los pacientes.",
      },
    },
    items: {
      r1: {
        id: "r1",
        icon: "fas fa-hospital",
        language: {
          en: { item_title: "Hospital Registration", item_description: "Valid clinic or hospital registration license." },
          ar: { item_title: "ترخيص المستشفى", item_description: "رخصة تسجيل سارية للعيادة أو المستشفى." },
          fr: { item_title: "Enregistrement d'hôpital", item_description: "Licence d'exploitation clinique ou hospitalière valide." },
          es: { item_title: "Registro hospitalario", item_description: "Licencia vigente de clínica u hospital." },
        },
      },
      r2: {
        id: "r2",
        icon: "fas fa-id-card",
        language: {
          en: { item_title: "KYC Verification", item_description: "Government ID front/back upload for hospital administrator." },
          ar: { item_title: "التحقق من الهوية KYC", item_description: "رفع صورة الهوية الرسمية لمدير المستشفى." },
          fr: { item_title: "Vérification KYC", item_description: "Pièce d'identité recto/verso du responsable de l'hôpital." },
          es: { item_title: "Verificación KYC", item_description: "Documento oficial de identidad del administrador del hospital." },
        },
      },
      r3: {
        id: "r3",
        icon: "fas fa-user-md",
        language: {
          en: { item_title: "Doctor Roster", item_description: "Specialist credentials, consultation fees, and weekly schedules." },
          ar: { item_title: "قائمة الأطباء", item_description: "بيانات الأطباء المتخصصين ورسوم الاستشارة والجداول الأسبوعية." },
          fr: { item_title: "Liste des médecins", item_description: "Diplômes des spécialistes, honoraires et plannings hebdomadaires." },
          es: { item_title: "Plantilla médica", item_description: "Credenciales de especialistas, tarifas y horarios semanales." },
        },
      },
    },
  },
  [SiteSectionConst.SITE_COOKIE]: {
    status: true,
    link: "privacy-policy",
    desc: "We use cookies to enhance your browsing experience, personalize language preferences, and keep your healthcare sessions secure.",
  },
};

export const DEFAULT_BLOG_CATEGORIES = [
  {
    _id: "default-cat-doctor-details",
    slug: "doctor-details",
    name: {
      language: {
        en: { name: "Doctor Details" },
        ar: { name: "تفاصيل الأطباء" },
        fr: { name: "Détails des médecins" },
        es: { name: "Detalles médicos" },
      },
    },
    status: true,
  },
  {
    _id: "default-cat-service-list",
    slug: "service-list",
    name: {
      language: {
        en: { name: "Service List" },
        ar: { name: "قائمة الخدمات" },
        fr: { name: "Liste des services" },
        es: { name: "Lista de servicios" },
      },
    },
    status: true,
  },
];

export const DEFAULT_BLOGS = [
  {
    _id: "default-blog-1",
    category_id: "default-cat-doctor-details",
    slug: "why-digital-healthcare-platforms-are-the-future-of-patient-care",
    status: true,
    createdAt: "2025-05-12T10:00:00.000Z",
    data: {
      image: "10063a33-7031-4e52-b792-f381d02e744c.webp",
      language: {
        en: {
          title: "Why Digital Healthcare Platforms Are the Future of Patient Care",
          description:
            "<p>Digital booking systems cut waiting room bottlenecks and connect patients with verified specialists in seconds. Patients can compare hospital branches, check live weekday appointment slots, and receive instant confirmations from any device.</p>",
          tags: ["doctor", "digital-health"],
        },
        ar: {
          title: "لماذا تعد منصات الرعاية الصحية الرقمية مستقبل رعاية المرضى",
          description:
            "<p>تقلل أنظمة الحجز الرقمية من الازدحام وتصل المرضى بأطباء متخصصين معتمدين خلال ثوانٍ، مع مقارنة الفروع ومعرفة المواعيد المتاحة فورًا.</p>",
          tags: ["أطباء", "صحة-رقمية"],
        },
        fr: {
          title: "Pourquoi les plateformes de santé numériques sont l'avenir des soins",
          description:
            "<p>Les systèmes de réservation numérique réduisent les délais d'attente et relient les patients à des spécialistes vérifiés en quelques secondes.</p>",
          tags: ["médecin", "e-santé"],
        },
        es: {
          title: "Por qué las plataformas de salud digital son el futuro del cuidado médico",
          description:
            "<p>Los sistemas digitales reducen las esperas y conectan a los pacientes con especialistas verificados en segundos desde cualquier dispositivo.</p>",
          tags: ["médico", "salud-digital"],
        },
      },
    },
  },
  {
    _id: "default-blog-2",
    category_id: "default-cat-service-list",
    slug: "how-branch-wise-hospital-management-improves-service-quality",
    status: true,
    createdAt: "2025-05-10T10:00:00.000Z",
    data: {
      image: "09454aaa-44f6-456f-9f72-4506eba09bfc.webp",
      language: {
        en: {
          title: "How Branch-Wise Hospital Management Improves Service Quality",
          description:
            "<p>Coordinating departments and schedules across multiple city branches ensures higher slot utilization and smoother patient journeys. Each hospital portal centralizes diagnostics, consultations, and payout tracking in one place.</p>",
          tags: ["hospital", "management"],
        },
        ar: {
          title: "كيف تحسن إدارة المستشفيات متعددة الفروع جودة الخدمة",
          description:
            "<p>تنسيق الأقسام والجداول عبر الفروع يرفع كفاءة المواعيد ويسهل رحلة المريض داخل بوابة موحدة للفحوصات والاستشارات.</p>",
          tags: ["مستشفى", "إدارة"],
        },
        fr: {
          title: "Comment la gestion par succursale améliore la qualité des soins",
          description:
            "<p>Coordonner départements et plannings entre plusieurs sites optimise les créneaux et fluidifie le parcours des patients.</p>",
          tags: ["hôpital", "gestion"],
        },
        es: {
          title: "Cómo la gestión hospitalaria por sucursales mejora la atención",
          description:
            "<p>Coordinar departamentos y horarios en varias sedes optimiza la disponibilidad y mejora la experiencia del paciente.</p>",
          tags: ["hospital", "gestión"],
        },
      },
    },
  },
  {
    _id: "default-blog-3",
    category_id: "default-cat-service-list",
    slug: "why-home-healthcare-services-are-in-high-demand",
    status: true,
    createdAt: "2025-05-08T10:00:00.000Z",
    data: {
      image: "55556bdf-5551-4c3f-a357-156d36570973.webp",
      language: {
        en: {
          title: "Why Home Healthcare Services Are in High Demand",
          description:
            "<p>Home sample collection and diagnostic testing bring hospital-grade convenience directly to elderly and busy patients. Book morning or evening visits effortlessly with transparent pricing.</p>",
          tags: ["home-service", "diagnostics"],
        },
        ar: {
          title: "لماذا يزداد الطلب على خدمات الرعاية الصحية المنزلية",
          description:
            "<p>يوفر سحب العينات المنزلي والفحوصات التشخيصية راحة المستشفى مباشرة للمرضى وكبار السن بأسعار واضحة.</p>",
          tags: ["خدمة-منزلية", "فحوصات"],
        },
        fr: {
          title: "Pourquoi les soins de santé à domicile sont très demandés",
          description:
            "<p>Les prélèvements et analyses à domicile offrent un confort hospitalier aux personnes âgées et actives avec une tarification transparente.</p>",
          tags: ["soins-domicile", "diagnostics"],
        },
        es: {
          title: "Por qué los servicios médicos a domicilio tienen alta demanda",
          description:
            "<p>La toma de muestras en casa brinda comodidad hospitalaria a personas mayores y ocupadas con precios transparentes.</p>",
          tags: ["domicilio", "diagnósticos"],
        },
      },
    },
  },
  {
    _id: "default-blog-4",
    category_id: "default-cat-service-list",
    slug: "the-importance-of-multiple-payment-gateways-in-healthcare-apps",
    status: true,
    createdAt: "2025-05-05T10:00:00.000Z",
    data: {
      image: "88fbaf87-08d1-435a-b0f7-94a04272b429.webp",
      language: {
        en: {
          title: "The Importance of Multiple Payment Gateways in Healthcare Apps",
          description:
            "<p>Supporting Stripe, PayPal, Flutterwave, Paystack, Razorpay, and cash-at-clinic removes friction for every patient and helps hospitals settle online bookings securely.</p>",
          tags: ["payments", "healthcare"],
        },
        ar: {
          title: "أهمية تعدد بوابات الدفع في تطبيقات الرعاية الصحية",
          description:
            "<p>دعم Stripe وPayPal وFlutterwave وPaystack وRazorpay والدفع النقدي يزيل أي عائق أمام المرضى ويسهل تسوية مدفوعات المستشفيات بأمان.</p>",
          tags: ["مدفوعات", "رعاية-صحية"],
        },
        fr: {
          title: "L'importance des passerelles de paiement multiples en santé",
          description:
            "<p>Supporter Stripe, PayPal, Flutterwave, Paystack, Razorpay et le paiement sur place facilite chaque réservation en toute sécurité.</p>",
          tags: ["paiements", "santé"],
        },
        es: {
          title: "Importancia de múltiples pasarelas de pago en apps de salud",
          description:
            "<p>Soportar Stripe, PayPal, Flutterwave, Paystack, Razorpay y pago en efectivo elimina barreras para cada paciente.</p>",
          tags: ["pagos", "salud"],
        },
      },
    },
  },
];

export const DEFAULT_SEARCH_HOSPITALS = [
  {
    _id: "default-hospital-delta",
    hospital_name: "Delta Medical",
    branches: [
      {
        _id: "default-branch-dhanmondi",
        name: "Dhanmondi",
        departments: [
          { _id: "default-dept-dental", name: "Dental" },
          { _id: "default-dept-ophthalmology", name: "Ophthalmology" },
          { _id: "default-dept-pediatric-surgery", name: "Pediatric Surgery" },
          { _id: "default-dept-nephrology", name: "Nephrology" },
        ],
      },
      {
        _id: "default-branch-mirpur",
        name: "Mirpur",
        departments: [
          { _id: "default-dept-dental", name: "Dental" },
          { _id: "default-dept-ophthalmology", name: "Ophthalmology" },
        ],
      },
      {
        _id: "default-branch-uttora",
        name: "Uttora",
        departments: [
          { _id: "default-dept-pediatric-surgery", name: "Pediatric Surgery" },
          { _id: "default-dept-nephrology", name: "Nephrology" },
        ],
      },
    ],
  },
];

export const DEFAULT_DOCTORS = [
  {
    _id: "default-doctor-1",
    hospital_id: "default-hospital-delta",
    branch_id: "default-branch-dhanmondi",
    department_id: "default-dept-dental",
    slug: "dr-patrick-soon",
    name: "Dr. Chukwudi Eze",
    title: "Senior Consultant",
    qualification: "MBBS, FWACS, MD",
    specialty: "Dental & Oral Surgery",
    fees: 500,
    image: "doctor-1.webp",
  },
  {
    _id: "default-doctor-2",
    hospital_id: "default-hospital-delta",
    branch_id: "default-branch-dhanmondi",
    department_id: "default-dept-pediatric-surgery",
    slug: "dr-folake-adeola",
    name: "Dr. Folake Adeola",
    title: "Associate Professor",
    qualification: "MBBS, FMCS (Pediatric Surgery)",
    specialty: "Pediatric Surgery",
    fees: 450,
    image: "doctor-2.webp",
  },
];

export const DEFAULT_INVESTIGATIONS = [
  {
    _id: "default-inv-1",
    name: "Complete Blood Count (CBC)",
    slug: "complete-blood-count-cbc",
    regular_price: 45,
    offer_price: 35,
    home_service: true,
    hospital_name: "Delta Medical",
  },
  {
    _id: "default-inv-2",
    name: "Lipid Profile Screening",
    slug: "lipid-profile-screening",
    regular_price: 60,
    offer_price: 48,
    home_service: true,
    hospital_name: "Delta Medical",
  },
  {
    _id: "default-inv-3",
    name: "Digital Chest X-Ray",
    slug: "digital-chest-x-ray",
    regular_price: 80,
    offer_price: 65,
    home_service: false,
    hospital_name: "Delta Medical",
  },
  {
    _id: "default-inv-4",
    name: "Thyroid Function Panel (TSH/T3/T4)",
    slug: "thyroid-function-panel",
    regular_price: 75,
    offer_price: 55,
    home_service: true,
    hospital_name: "Delta Medical",
  },
];

export const DEFAULT_HEALTH_PACKAGES = [
  {
    _id: "default-pkg-1",
    name: "Executive Full Body Checkup",
    title: "Includes CBC, Lipid Profile, Liver Function, Kidney Panel, Fasting Glucose, and ECG.",
    slug: "executive-full-body-checkup",
    regular_price: 220,
    offer_price: 165,
  },
  {
    _id: "default-pkg-2",
    name: "Cardiac Wellness Package",
    title: "Echocardiogram, Stress ECG, Lipid Profile, HbA1c, and Cardiologist consultation.",
    slug: "cardiac-wellness-package",
    regular_price: 180,
    offer_price: 140,
  },
  {
    _id: "default-pkg-3",
    name: "Diabetes Care Screening",
    title: "HbA1c, Fasting & Post-Prandial Glucose, Microalbuminuria, and Renal check.",
    slug: "diabetes-care-screening",
    regular_price: 110,
    offer_price: 85,
  },
  {
    _id: "default-pkg-4",
    name: "Senior Citizen Wellness",
    title: "Comprehensive blood chemistry, Vitamin D, Calcium, TSH, and Bone Mineral screen.",
    slug: "senior-citizen-wellness",
    regular_price: 195,
    offer_price: 150,
  },
];

export const DEFAULT_BRANCHES = [
  { _id: "default-branch-dhanmondi", name: "Dhanmondi Branch", slug: "dhanmondi-branch" },
  { _id: "default-branch-mirpur", name: "Mirpur Branch", slug: "mirpur-branch" },
  { _id: "default-branch-uttora", name: "Uttora Branch", slug: "uttora-branch" },
];
