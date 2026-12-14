
/* ==========================================================
   SAQR LAB - Application Logic (v2)
   - Web client for the Saqr Lab server API (server + PostgreSQL)
   - Users: 1 admin + 1 accountant + 5 lab technicians
   - Structured test catalog with parameters & reference ranges
   ========================================================== */

(function () {
  'use strict';

  // -------------------- CONSTANTS --------------------
  const REMEMBER_KEY = 'saqr_lab_remember_v2';
  const API_BASE = '';

  // -------------------- TEST CATALOG --------------------
  // Reference ranges are common adult general ranges (may vary by lab/method).
  // Each test: { code, name, group, price, sampleType, tat, parameters: [ ... ] }
  // parameter: { key, name, unit, ref, low, high, lowF, highF, type('number'|'text'|'select'), options }
  const TEST_CATALOG = [
    {
      code: 'CBC', name: 'صورة دم كاملة (CBC)', group: 'هيماتولوجي', price: 180, sampleType: 'دم كامل (EDTA)', tat: '60 دقيقة',
      parameters: [
        { key:'hb',   name:'الهيموجلوبين (Hemoglobin)',        unit:'g/dL',     ref:'ذ: 13 - 17 / أ: 12 - 15', low:13, high:17, lowF:12, highF:15, type:'number' },
        { key:'rbc',  name:'عدد كريات الدم الحمراء (RBC)',     unit:'10^6/µL',  ref:'ذ: 4.5 - 5.9 / أ: 4.1 - 5.1', low:4.5, high:5.9, lowF:4.1, highF:5.1, type:'number', step:'0.01' },
        { key:'hct',  name:'الهيماتوكريت (HCT)',               unit:'%',        ref:'ذ: 41 - 53 / أ: 36 - 46', low:41, high:53, lowF:36, highF:46, type:'number', step:'0.1' },
        { key:'mcv',  name:'متوسط حجم الكرية (MCV)',           unit:'fL',       ref:'80 - 100', low:80, high:100, type:'number', step:'0.1' },
        { key:'mch',  name:'متوسط هيموجلوبين الكرية (MCH)',    unit:'pg',       ref:'27 - 32', low:27, high:32, type:'number', step:'0.1' },
        { key:'mchc', name:'تركيز هيموجلوبين الكرية (MCHC)',   unit:'g/dL',     ref:'32 - 36', low:32, high:36, type:'number', step:'0.1' },
        { key:'plt',  name:'الصفائح الدموية (Platelets)',      unit:'10^3/µL',  ref:'150 - 450', low:150, high:450, type:'number' },
        { key:'wbc',  name:'عدد كريات الدم البيضاء (WBC)',     unit:'10^3/µL',  ref:'4.0 - 11.0', low:4, high:11, type:'number', step:'0.1' },
        { key:'neut', name:'العدلات (Neutrophils)',            unit:'%',        ref:'40 - 70', low:40, high:70, type:'number', step:'0.1' },
        { key:'lymph',name:'الليمفاويات (Lymphocytes)',        unit:'%',        ref:'20 - 40', low:20, high:40, type:'number', step:'0.1' },
        { key:'mono', name:'المونوسايت (Monocytes)',           unit:'%',        ref:'2 - 8', low:2, high:8, type:'number', step:'0.1' },
        { key:'eos',  name:'الإيزينوفيل (Eosinophils)',        unit:'%',        ref:'1 - 4', low:1, high:4, type:'number', step:'0.1' },
        { key:'baso', name:'البازوفيل (Basophils)',            unit:'%',        ref:'0 - 1', low:0, high:1, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'FBS', name: 'سكر صائم (Fasting Blood Sugar)', group: 'كيمياء الدم', price: 60, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'fbs', name:'جلوكوز صائم (FBS)', unit:'mg/dL', ref:'70 - 99 (طبيعي)', low:70, high:99, type:'number' }
      ]
    },
    {
      code: 'PPBS', name: 'سكر بعد الأكل بساعتين (PPBS)', group: 'كيمياء الدم', price: 60, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'ppbs', name:'جلوكوز بعد الأكل (2h PP)', unit:'mg/dL', ref:'أقل من 140', low:null, high:140, type:'number' }
      ]
    },
    {
      code: 'RBS', name: 'سكر عشوائي (Random Blood Sugar)', group: 'كيمياء الدم', price: 60, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'rbs', name:'جلوكوز عشوائي (RBS)', unit:'mg/dL', ref:'70 - 140', low:70, high:140, type:'number' }
      ]
    },
    {
      code: 'HBA1C', name: 'السكر التراكمي (HbA1c)', group: 'كيمياء الدم', price: 220, sampleType: 'دم كامل (EDTA)', tat: '120 دقيقة',
      parameters: [
        { key:'hba1c', name:'HbA1c', unit:'%', ref:'4.0 - 5.6 (طبيعي)', low:4.0, high:5.6, type:'number', step:'0.1' },
        { key:'eag',   name:'متوسط الجلوكوز التقديري (eAG)', unit:'mg/dL', ref:'—', type:'number' }
      ]
    },
    {
      code: 'LIPID', name: 'دهون الدم الكاملة (Lipid Profile)', group: 'كيمياء الدم', price: 420, sampleType: 'سيرم (صائم 12 س)', tat: '3 ساعات',
      parameters: [
        { key:'chol',  name:'الكوليسترول الكلي (Total Cholesterol)', unit:'mg/dL', ref:'مرغوب: أقل من 200', low:null, high:200, type:'number' },
        { key:'tg',    name:'الدهون الثلاثية (Triglycerides)',        unit:'mg/dL', ref:'مرغوب: أقل من 150', low:null, high:150, type:'number' },
        { key:'hdl',   name:'الكوليسترول النافع (HDL)',               unit:'mg/dL', ref:'أكثر من 40 (ذ) / 50 (أ)', low:40, high:null, lowF:50, highF:null, type:'number' },
        { key:'ldl',   name:'الكوليسترول الضار (LDL)',                unit:'mg/dL', ref:'مرغوب: أقل من 100', low:null, high:100, type:'number' },
        { key:'vldl',  name:'VLDL',                                    unit:'mg/dL', ref:'5 - 40', low:5, high:40, type:'number', step:'0.1' },
        { key:'risk',  name:'نسبة الخطورة (Chol/HDL)',                 unit:'Ratio', ref:'أقل من 5', low:null, high:5, type:'number', step:'0.1' }
      ]
    },

    {
      code: 'LFT', name: 'وظائف الكبد (Liver Function Tests)', group: 'كيمياء الدم', price: 350, sampleType: 'سيرم', tat: '3 ساعات',
      parameters: [
        { key:'alt',   name:'ALT (SGPT)',            unit:'U/L',   ref:'حتى 41', low:null, high:41, type:'number' },
        { key:'ast',   name:'AST (SGOT)',            unit:'U/L',   ref:'حتى 40', low:null, high:40, type:'number' },
        { key:'alp',   name:'ALP (الفوسفاتاز القلوي)', unit:'U/L', ref:'40 - 129', low:40, high:129, type:'number' },
        { key:'ggt',   name:'GGT',                   unit:'U/L',   ref:'ذ: حتى 60 / أ: حتى 40', low:null, high:60, highF:40, type:'number' },
        { key:'tbili', name:'البيليروبين الكلي (Total Bilirubin)', unit:'mg/dL', ref:'0.1 - 1.2', low:0.1, high:1.2, type:'number', step:'0.1' },
        { key:'dbili', name:'البيليروبين المباشر (Direct)',        unit:'mg/dL', ref:'0.0 - 0.3', low:0, high:0.3, type:'number', step:'0.1' },
        { key:'ibili', name:'البيليروبين غير المباشر (Indirect)',  unit:'mg/dL', ref:'0.1 - 0.9', low:0.1, high:0.9, type:'number', step:'0.1' },
        { key:'alb',   name:'الألبومين (Albumin)',    unit:'g/dL',  ref:'3.5 - 5.2', low:3.5, high:5.2, type:'number', step:'0.1' },
        { key:'tp',    name:'البروتين الكلي (Total Protein)', unit:'g/dL', ref:'6.4 - 8.3', low:6.4, high:8.3, type:'number', step:'0.1' },
        { key:'ag',    name:'نسبة A/G',               unit:'Ratio', ref:'1.0 - 2.1', low:1.0, high:2.1, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'ALT', name: 'ALT (SGPT)', group: 'كيمياء الدم', price: 80, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'alt', name:'ALT (SGPT)', unit:'U/L', ref:'حتى 41', low:null, high:41, type:'number' }
      ]
    },
    {
      code: 'AST', name: 'AST (SGOT)', group: 'كيمياء الدم', price: 80, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'ast', name:'AST (SGOT)', unit:'U/L', ref:'حتى 40', low:null, high:40, type:'number' }
      ]
    },
    {
      code: 'KFT', name: 'وظائف الكلى (Kidney Function Tests)', group: 'كيمياء الدم', price: 280, sampleType: 'سيرم', tat: '3 ساعات',
      parameters: [
        { key:'urea', name:'اليوريا (Urea)',             unit:'mg/dL', ref:'15 - 45', low:15, high:45, type:'number' },
        { key:'bun',  name:'نيتروجين اليوريا (BUN)',     unit:'mg/dL', ref:'7 - 20', low:7, high:20, type:'number', step:'0.1' },
        { key:'creat',name:'الكرياتينين (Creatinine)',   unit:'mg/dL', ref:'ذ: 0.7 - 1.3 / أ: 0.6 - 1.1', low:0.7, high:1.3, lowF:0.6, highF:1.1, type:'number', step:'0.01' },
        { key:'ua',   name:'حمض اليوريك (Uric Acid)',    unit:'mg/dL', ref:'ذ: 3.4 - 7.0 / أ: 2.4 - 6.0', low:3.4, high:7.0, lowF:2.4, highF:6.0, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'CREAT', name: 'كرياتينين (Creatinine)', group: 'كيمياء الدم', price: 70, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'creat', name:'الكرياتينين (Creatinine)', unit:'mg/dL', ref:'ذ: 0.7 - 1.3 / أ: 0.6 - 1.1', low:0.7, high:1.3, lowF:0.6, highF:1.1, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'UREA', name: 'يوريا (Urea)', group: 'كيمياء الدم', price: 70, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'urea', name:'اليوريا (Urea)', unit:'mg/dL', ref:'15 - 45', low:15, high:45, type:'number' }
      ]
    },
    {
      code: 'URIC', name: 'حمض اليوريك (Uric Acid)', group: 'كيمياء الدم', price: 80, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'ua', name:'حمض اليوريك (Uric Acid)', unit:'mg/dL', ref:'ذ: 3.4 - 7.0 / أ: 2.4 - 6.0', low:3.4, high:7.0, lowF:2.4, highF:6.0, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'ELECT', name: 'أملاح ومعادن (Electrolytes)', group: 'كيمياء الدم', price: 250, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'na',  name:'صوديوم (Sodium)',    unit:'mEq/L', ref:'135 - 145', low:135, high:145, type:'number' },
        { key:'k',   name:'بوتاسيوم (Potassium)', unit:'mEq/L', ref:'3.5 - 5.1', low:3.5, high:5.1, type:'number', step:'0.1' },
        { key:'ca',  name:'كالسيوم كلي (Calcium)', unit:'mg/dL', ref:'8.6 - 10.2', low:8.6, high:10.2, type:'number', step:'0.1' },
        { key:'mg',  name:'ماغنسيوم (Magnesium)', unit:'mg/dL', ref:'1.7 - 2.4', low:1.7, high:2.4, type:'number', step:'0.1' },
        { key:'phos',name:'فوسفور (Phosphorus)',  unit:'mg/dL', ref:'2.5 - 4.5', low:2.5, high:4.5, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'NA', name: 'صوديوم (Sodium)', group: 'كيمياء الدم', price: 70, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [ { key:'na', name:'صوديوم (Sodium)', unit:'mEq/L', ref:'135 - 145', low:135, high:145, type:'number' } ]
    },
    {
      code: 'K', name: 'بوتاسيوم (Potassium)', group: 'كيمياء الدم', price: 70, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [ { key:'k', name:'بوتاسيوم (Potassium)', unit:'mEq/L', ref:'3.5 - 5.1', low:3.5, high:5.1, type:'number', step:'0.1' } ]
    },
    {
      code: 'CA', name: 'كالسيوم كلي (Calcium)', group: 'كيمياء الدم', price: 80, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [ { key:'ca', name:'كالسيوم كلي (Calcium)', unit:'mg/dL', ref:'8.6 - 10.2', low:8.6, high:10.2, type:'number', step:'0.1' } ]
    },

    {
      code: 'IRON', name: 'دراسات الحديد (Iron Profile)', group: 'كيمياء الدم', price: 300, sampleType: 'سيرم', tat: '3 ساعات',
      parameters: [
        { key:'iron',  name:'حديد السيرم (Serum Iron)', unit:'µg/dL', ref:'ذ: 65 - 175 / أ: 50 - 170', low:65, high:175, lowF:50, highF:170, type:'number' },
        { key:'tibc',  name:'سعة ارتباط الحديد (TIBC)',  unit:'µg/dL', ref:'250 - 450', low:250, high:450, type:'number' },
        { key:'ferr',  name:'فيريتين (Ferritin)',        unit:'ng/mL', ref:'ذ: 30 - 400 / أ: 15 - 150', low:30, high:400, lowF:15, highF:150, type:'number', step:'0.1' },
        { key:'tsat',  name:'تشبع الترانسفيرين (TSAT)',  unit:'%',     ref:'20 - 50', low:20, high:50, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'FERR', name: 'فيريتين (Ferritin)', group: 'كيمياء الدم', price: 260, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [ { key:'ferr', name:'فيريتين (Ferritin)', unit:'ng/mL', ref:'ذ: 30 - 400 / أ: 15 - 150', low:30, high:400, lowF:15, highF:150, type:'number', step:'0.1' } ]
    },
    {
      code: 'VITD', name: 'فيتامين د (25-OH Vitamin D)', group: 'فيتامينات', price: 450, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'vitd', name:'فيتامين د (25-OH)', unit:'ng/mL', ref:'30 - 100 (كافٍ)', low:30, high:100, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'VITB12', name: 'فيتامين ب12 (Vitamin B12)', group: 'فيتامينات', price: 350, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'b12', name:'فيتامين B12', unit:'pg/mL', ref:'200 - 900', low:200, high:900, type:'number' }
      ]
    },
    {
      code: 'THYROID', name: 'وظائف الغدة الدرقية (TSH, FT3, FT4)', group: 'هرمونات', price: 450, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'tsh', name:'الهرمون المنبه للدرقية (TSH)', unit:'µIU/mL', ref:'0.4 - 4.0', low:0.4, high:4.0, type:'number', step:'0.01' },
        { key:'ft3', name:'Free T3', unit:'pg/mL', ref:'2.0 - 4.4', low:2.0, high:4.4, type:'number', step:'0.01' },
        { key:'ft4', name:'Free T4', unit:'ng/dL', ref:'0.93 - 1.7', low:0.93, high:1.7, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'TSH', name: 'الهرمون المنبه للدرقية (TSH)', group: 'هرمونات', price: 200, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'tsh', name:'TSH', unit:'µIU/mL', ref:'0.4 - 4.0', low:0.4, high:4.0, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'FT4', name: 'هرمون الغدة (Free T4)', group: 'هرمونات', price: 180, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'ft4', name:'Free T4', unit:'ng/dL', ref:'0.93 - 1.7', low:0.93, high:1.7, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'FT3', name: 'هرمون الغدة (Free T3)', group: 'هرمونات', price: 180, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'ft3', name:'Free T3', unit:'pg/mL', ref:'2.0 - 4.4', low:2.0, high:4.4, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'CRP', name: 'بروتين سي التفاعلي (CRP)', group: 'مناعة/التهاب', price: 150, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'crp', name:'CRP', unit:'mg/L', ref:'أقل من 5', low:null, high:5, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'ESR', name: 'سرعة الترسيب (ESR)', group: 'هيماتولوجي', price: 80, sampleType: 'دم كامل', tat: '90 دقيقة',
      parameters: [
        { key:'esr', name:'ESR', unit:'mm/hr', ref:'ذ: 0 - 15 / أ: 0 - 20', low:0, high:15, highF:20, type:'number' }
      ]
    },
    {
      code: 'URINE', name: 'تحليل بول كامل (Urine Analysis)', group: 'بول وبراز', price: 80, sampleType: 'بول عشوائي', tat: '60 دقيقة',
      parameters: [
        { key:'color',     name:'اللون (Color)',           unit:'', ref:'أصفر فاتح/كهرماني', type:'text' },
        { key:'aspect',    name:'المظهر (Aspect)',         unit:'', ref:'صافي (Clear)', type:'select', options:['صافي (Clear)','عكر قليلًا','عكر (Turbid)'] },
        { key:'spgr',      name:'الكثافة النوعية (Sp. Gravity)', unit:'', ref:'1.005 - 1.030', type:'text' },
        { key:'ph',        name:'الأس الهيدروجيني (pH)',   unit:'', ref:'4.5 - 8.0', type:'text' },
        { key:'protein',   name:'بروتين (Protein)',        unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'glucose',   name:'جلوكوز (Glucose)',        unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'ketones',   name:'أجسام كيتونية (Ketones)', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'blood',     name:'دم (Blood)',              unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'nitrite',   name:'نتريت (Nitrite)',         unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] },
        { key:'leuko',     name:'خلايا دم بيضاء (Leukocytes)', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','أثر (Trace)','(+)','(++)','(+++)'] },
        { key:'rbc_micro', name:'كرات دم حمراء (RBCs)',    unit:'/HPF', ref:'0 - 2', type:'text' },
        { key:'wbc_micro', name:'خلايا صديدية (Pus cells)',unit:'/HPF', ref:'0 - 5', type:'text' },
        { key:'epith',     name:'خلايا طلائية (Epithelial)',unit:'/HPF', ref:'قليل', type:'text' },
        { key:'crystals',  name:'أملاح/بلورات (Crystals)', unit:'', ref:'لا يوجد', type:'text' },
        { key:'casts',     name:'اسطوانات (Casts)',        unit:'', ref:'لا يوجد', type:'text' },
        { key:'bacteria',  name:'بكتيريا (Bacteria)',      unit:'', ref:'لا يوجد', type:'text' }
      ]
    },
    {
      code: 'STOOL', name: 'تحليل براز كامل (Stool Analysis)', group: 'بول وبراز', price: 100, sampleType: 'براز', tat: '60 دقيقة',
      parameters: [
        { key:'consistency', name:'القوام (Consistency)', unit:'', ref:'متماسك (Formed)', type:'text' },
        { key:'st_color',    name:'اللون (Color)',       unit:'', ref:'بني', type:'text' },
        { key:'mucus',       name:'مخاط (Mucus)',        unit:'', ref:'لا يوجد', type:'select', options:['لا يوجد','موجود (+)','موجود (++)'] },
        { key:'st_blood',    name:'دم (Blood)',          unit:'', ref:'لا يوجد', type:'select', options:['لا يوجد','موجود (+)','موجود (++)'] },
        { key:'parasites',   name:'طفيليات (Parasites)', unit:'', ref:'لا يوجد', type:'text' },
        { key:'ova',         name:'بويضات/كيسات (Ova/Cysts)', unit:'', ref:'لا يوجد', type:'text' },
        { key:'st_rbc',      name:'RBCs',                unit:'/HPF', ref:'0 - 1', type:'text' },
        { key:'st_wbc',      name:'WBCs (Pus cells)',    unit:'/HPF', ref:'0 - 2', type:'text' },
        { key:'undigested',  name:'بقايا طعام غير مهضوم', unit:'', ref:'لا يوجد/قليل', type:'text' }
      ]
    },

    {
      code: 'PT', name: 'سيولة الدم (PT / INR)', group: 'تجلط الدم', price: 150, sampleType: 'بلازما (سترات)', tat: '2 ساعات',
      parameters: [
        { key:'pt_patient', name:'زمن البروثرومبين (PT - Patient)', unit:'sec', ref:'11 - 13.5', low:11, high:13.5, type:'number', step:'0.1' },
        { key:'pt_control', name:'زمن البروثرومبين (Control)',      unit:'sec', ref:'11 - 13.5', type:'number', step:'0.1' },
        { key:'activity',   name:'النشاط (Activity)',                unit:'%',   ref:'70 - 100', low:70, high:100, type:'number', step:'0.1' },
        { key:'inr',        name:'INR',                              unit:'',    ref:'0.8 - 1.2 (بدون علاج)', low:0.8, high:1.2, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'PTT', name: 'زمن التجلط الجزئي (PTT)', group: 'تجلط الدم', price: 150, sampleType: 'بلازما (سترات)', tat: '2 ساعات',
      parameters: [
        { key:'ptt_patient', name:'PTT (Patient)', unit:'sec', ref:'25 - 35', low:25, high:35, type:'number', step:'0.1' },
        { key:'ptt_control', name:'PTT (Control)', unit:'sec', ref:'25 - 35', type:'number', step:'0.1' }
      ]
    },
    {
      code: 'BHCG', name: 'هرمون الحمل الرقمي (Beta HCG)', group: 'هرمونات', price: 250, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'bhcg', name:'Beta HCG', unit:'mIU/mL', ref:'غير حامل: أقل من 5', low:null, high:5, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'HCGQ', name: 'اختبار حمل (Pregnancy Test - Qualitative)', group: 'هرمونات', price: 60, sampleType: 'بول/سيرم', tat: '30 دقيقة',
      parameters: [
        { key:'hcgq', name:'نتيجة الحمل (HCG)', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] }
      ]
    },
    {
      code: 'PROL', name: 'هرمون اللبن (Prolactin)', group: 'هرمونات', price: 250, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'prol', name:'Prolactin', unit:'ng/mL', ref:'ذ: 4 - 15 / أ: 5 - 23', low:4, high:15, lowF:5, highF:23, type:'number', step:'0.1' }
      ]
    },
    {
      code: 'PSA', name: 'مستضد البروستاتا (PSA Total)', group: 'أورام', price: 300, sampleType: 'سيرم', tat: '24 ساعة',
      parameters: [
        { key:'psa', name:'PSA Total', unit:'ng/mL', ref:'0 - 4.0', low:0, high:4.0, type:'number', step:'0.01' }
      ]
    },
    {
      code: 'HBSAG', name: 'فيروس التهاب الكبد ب (HBsAg)', group: 'فيروسات', price: 180, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'hbsag', name:'HBsAg', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] }
      ]
    },
    {
      code: 'HCV', name: 'فيروس التهاب الكبد سي (HCV Ab)', group: 'فيروسات', price: 200, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'hcv', name:'HCV Antibodies', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] }
      ]
    },
    {
      code: 'HIV', name: 'فيروس نقص المناعة (HIV Ab)', group: 'فيروسات', price: 200, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'hiv', name:'HIV I/II Antibodies', unit:'', ref:'سلبي (Negative)', type:'select', options:['سلبي (Negative)','إيجابي (Positive)'] }
      ]
    },
    {
      code: 'TROP', name: 'تروبونين (Troponin I)', group: 'إنزيمات القلب', price: 400, sampleType: 'سيرم', tat: '60 دقيقة',
      parameters: [
        { key:'trop', name:'Troponin I', unit:'ng/mL', ref:'أقل من 0.04', low:null, high:0.04, type:'number', step:'0.001' }
      ]
    },
    {
      code: 'CKMB', name: 'CK-MB', group: 'إنزيمات القلب', price: 300, sampleType: 'سيرم', tat: '2 ساعات',
      parameters: [
        { key:'ckmb', name:'CK-MB', unit:'U/L', ref:'حتى 25', low:null, high:25, type:'number' }
      ]
    },
    {
      code: 'BG', name: 'فصيلة الدم (Blood Group & Rh)', group: 'هيماتولوجي', price: 80, sampleType: 'دم كامل', tat: '30 دقيقة',
      parameters: [
        { key:'abo', name:'الفصيلة (ABO Group)', unit:'', ref:'—', type:'select', options:['A','B','AB','O'] },
        { key:'rh',  name:'عامل ريسس (Rh)',     unit:'', ref:'—', type:'select', options:['Positive (+)','Negative (-)'] }
      ]
    },
    {
      code: 'SEMEN', name: 'تحليل سائل منوي (Semen Analysis)', group: 'خصوبة', price: 300, sampleType: 'سائل منوي', tat: '2 ساعات',
      parameters: [
        { key:'volume',    name:'الحجم (Volume)',           unit:'mL',      ref:'≥ 1.5', type:'number', step:'0.1' },
        { key:'ph_s',      name:'pH',                        unit:'',        ref:'7.2 - 8.0', type:'text' },
        { key:'liquef',    name:'زمن الإسالة (Liquefaction)', unit:'min',    ref:'15 - 30', type:'text' },
        { key:'visc',      name:'اللزوجة (Viscosity)',       unit:'',        ref:'طبيعية', type:'text' },
        { key:'count',     name:'التركيز (Concentration)',   unit:'million/mL', ref:'≥ 15', type:'number', step:'0.1' },
        { key:'total',     name:'العدد الكلي (Total count)', unit:'million/ejaculate', ref:'≥ 39', type:'number', step:'0.1' },
        { key:'mot_active',name:'حركة تقدمية (Progressive)', unit:'%',       ref:'≥ 32', type:'number', step:'0.1' },
        { key:'mot_total', name:'الحركة الكلية (Total motility)', unit:'%',  ref:'≥ 40', type:'number', step:'0.1' },
        { key:'morph',     name:'الأشكال الطبيعية (Morphology)', unit:'%',    ref:'≥ 4', type:'number', step:'0.1' },
        { key:'pus',       name:'خلايا صديدية (Pus cells)',  unit:'/HPF',    ref:'0 - 2', type:'text' },
        { key:'rbc_s',     name:'RBCs',                      unit:'/HPF',    ref:'0 - 2', type:'text' }
      ]
    }
  ];

  // Quick-lookup by code
  const TEST_BY_CODE = {};
  TEST_CATALOG.forEach(t => { TEST_BY_CODE[t.code] = t; });

  function getTestByCode(code) { return TEST_BY_CODE[code] || null; }
  function getTestByName(name) {
    return TEST_CATALOG.find(t => t.name === name) || null;
  }
  function getTestByCodeOrName(codeOrName) {
    return getTestByCode(codeOrName) || getTestByName(codeOrName) || null;
  }

  // -------------------- UTILITIES --------------------
  function $(id) { return document.getElementById(id); }
  function q(sel, root) { return (root || document).querySelector(sel); }
  function qa(sel, root) { return Array.from((root || document).querySelectorAll(sel)); }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  function nowTime() {
    const d = new Date();
    let h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, '0');
    const ampm = h >= 12 ? 'م' : 'ص';
    h = h % 12; if (h === 0) h = 12;
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
  }
  function nowTimeISO() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
  }
  function formatTimeISO(iso) {
    if (!iso) return '—';
    const parts = iso.split(':');
    let h = parseInt(parts[0], 10);
    const m = parts[1] || '00';
    const ampm = h >= 12 ? 'م' : 'ص';
    h = h % 12; if (h === 0) h = 12;
    return `${String(h).padStart(2, '0')}:${m} ${ampm}`;
  }
  function formatDateAr(iso) {
    if (!iso) return '—';
    const d = new Date(iso + 'T00:00:00');
    return d.toLocaleDateString('ar-EG', { year: 'numeric', month: 'long', day: 'numeric' });
  }
  function formatGregorianLong(d) {
    return d.toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  }
  function formatHijri(d) {
    try {
      const fmt = new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' });
      return fmt.format(d) + ' هـ';
    } catch (e) { return '—'; }
  }
  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function uid() { return 'id_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8); }
  function initials(name) {
    const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'م';
    if (parts.length === 1) return parts[0].slice(0, 2);
    return parts[0][0] + parts[1][0];
  }

  function statusBadge(status) {
    const map = {
      done: { label: 'مكتمل', cls: 'done' },
      pending: { label: 'قيد الفحص', cls: 'pending' },
      review: { label: 'بانتظار المراجعة', cls: 'review' }
    };
    const s = map[status] || map.pending;
    return `<span class="badge ${s.cls}"><span class="badge-dot"></span>${s.label}</span>`;
  }

  function toast(msg, type) {
    let container = document.querySelector('.toast-container');
    if (!container) {
      container = document.createElement('div');
      container.className = 'toast-container';
      document.body.appendChild(container);
    }
    const t = document.createElement('div');
    t.className = 'toast ' + (type || '');
    t.textContent = msg;
    container.appendChild(t);
    setTimeout(() => { t.style.opacity = '0'; t.style.transition = 'opacity 200ms'; }, 2600);
    setTimeout(() => { t.remove(); }, 2900);
  }

  function showFormMsg(id, text, type) {
    const el = $(id); if (!el) return;
    el.textContent = text; el.className = 'form-msg show ' + (type || '');
  }
  function clearFormMsg(id) {
    const el = $(id); if (!el) return;
    el.textContent = ''; el.className = 'form-msg';
  }

  // -------------------- RESULT HELPERS --------------------
  function getEffectiveRange(param, gender) {
    // gender: 'ذكر' / 'أنثى'
    let low = param.low;
    let high = param.high;
    if (gender === 'أنثى') {
      if (param.lowF !== undefined && param.lowF !== null) low = param.lowF;
      if (param.highF !== undefined && param.highF !== null) high = param.highF;
    }
    return { low, high };
  }

  function computeFlag(param, value, gender) {
    if (value === '' || value === null || value === undefined) return '';
    if (param.type === 'select') {
      const v = String(value).trim();
      if (!v) return '';
      const ref = String(param.ref || '');
      // simple heuristic: negative/normal options are normal
      const normalHints = ['سلبي', 'Negative', 'صافي', 'Clear', 'لا يوجد', 'طبيعية', 'متماسك', 'بني', 'أصفر', 'كهرماني', 'قليل'];
      const isNormal = normalHints.some(h => v.toLowerCase().includes(h.toLowerCase()));
      // if ref contains 'سلبي' and value is positive => abnormal
      if (ref.includes('سلبي') || ref.toLowerCase().includes('negative')) {
        if (v.includes('إيجابي') || v.toLowerCase().includes('positive')) return 'H';
        if (v.includes('سلبي') || v.toLowerCase().includes('negative')) return '';
        // trace/+/++/+++ considered abnormal-ish
        if (v.includes('+')) return 'H';
        return '';
      }
      return isNormal ? '' : '';
    }
    if (param.type === 'number') {
      const num = Number(value);
      if (isNaN(num)) return '';
      const { low, high } = getEffectiveRange(param, gender);
      if (low !== null && low !== undefined && num < low) return 'L';
      if (high !== null && high !== undefined && num > high) return 'H';
      return '';
    }
    return '';
  }

  function flagLabel(flag) {
    if (flag === 'H') return '<span class="flag flag-h">مرتفع ↑</span>';
    if (flag === 'L') return '<span class="flag flag-l">منخفض ↓</span>';
    return '<span class="flag flag-n">طبيعي</span>';
  }
  function flagLabelShort(flag) {
    if (flag === 'H') return '<span class="flag flag-h">مرتفع</span>';
    if (flag === 'L') return '<span class="flag flag-l">منخفض</span>';
    return '<span class="flag flag-n">طبيعي</span>';
  }

  function buildResultSummary(sample) {
    // Build a short human-readable summary from structured results
    if (sample.results && sample.results.length > 0) {
      const abnormals = sample.results.filter(r => r.flag === 'H' || r.flag === 'L');
      if (abnormals.length === 0) return 'كل النتائج ضمن المعدل الطبيعي.';
      const parts = abnormals.slice(0, 4).map(r => {
        const name = r.name || r.key;
        return name + (r.flag === 'H' ? ' (مرتفع)' : ' (منخفض)');
      });
      return parts.join('، ') + (abnormals.length > 4 ? ` + ${abnormals.length - 4} أخرى` : '');
    }
    return sample.resultText || '';
  }

  // -------------------- DATA / STORAGE --------------------
  function makeResult(testCode, key, value) {
    const t = getTestByCode(testCode);
    if (!t) return null;
    const p = t.parameters.find(x => x.key === key);
    if (!p) return null;
    return { key: p.key, name: p.name, value: value, unit: p.unit || '', ref: p.ref || '' };
  }

  function buildResultsForSample(testCode, valuesMap, gender) {
    const t = getTestByCode(testCode);
    if (!t) return [];
    return t.parameters.map(p => {
      const raw = (valuesMap && Object.prototype.hasOwnProperty.call(valuesMap, p.key)) ? valuesMap[p.key] : '';
      const flag = computeFlag(p, raw, gender);
      return {
        key: p.key,
        name: p.name,
        value: raw,
        unit: p.unit || '',
        ref: p.ref || '',
        flag: flag
      };
    });
  }

  // -------------------- API CLIENT --------------------
  async function apiCall(path, options) {
    const opts = Object.assign({ credentials: 'same-origin', headers: {} }, options || {});
    if (opts.body && typeof opts.body !== 'string') {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(opts.body);
    }
    let res;
    try {
      res = await fetch(API_BASE + path, opts);
    } catch (e) {
      const err = new Error('تعذر الاتصال بالسيرفر. تحقق من اتصال الإنترنت.');
      err.offline = true;
      throw err;
    }
    let data = null;
    try { data = await res.json(); } catch (e) { /* ignore */ }
    if (!res.ok) {
      const err = new Error((data && data.error) || 'حدث خطأ غير متوقع في السيرفر.');
      err.status = res.status;
      if (res.status === 401 && currentUser) handleSessionExpired();
      throw err;
    }
    return data;
  }

  async function fetchState() {
    return apiCall('/api/state');
  }

  // -------------------- AUTH --------------------
  async function login(username, password, remember) {
    try {
      const res = await apiCall('/api/auth/login', {
        method: 'POST',
        body: { username: username, password: password, remember: !!remember }
      });
      if (remember) localStorage.setItem(REMEMBER_KEY, username);
      else localStorage.removeItem(REMEMBER_KEY);
      return { ok: true, user: res.user };
    } catch (e) {
      return { ok: false, msg: e.message };
    }
  }

  function handleSessionExpired() {
    stopSync();
    currentUser = null;
    db = { meta: {}, samples: [] };
    showLogin();
    toast('انتهت الجلسة. يرجى تسجيل الدخول من جديد.', 'warn');
  }

  async function logout() {
    try { await apiCall('/api/auth/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
    stopSync();
    currentUser = null;
    db = { meta: {}, samples: [] };
    showLogin();
    toast('تم تسجيل الخروج بنجاح.');
  }
  function applyRolePermissions() {
    const isAdmin = currentUser && currentUser.role === 'admin';
    qa('[data-admin-only="true"]').forEach(el => { el.style.display = isAdmin ? '' : 'none'; });
  }

  // -------------------- RENDERING --------------------
  let db = { meta: {}, samples: [] };
  let currentUser = null;
  let dashPage = 1;
  let lastRevision = -1;
  let syncTimer = null;
  const DASH_PAGE_SIZE = 5;

  function getTodaySamples() {
    const t = todayISO();
    return db.samples.filter(s => s.date === t);
  }

  function computeStats() {
    const today = getTodaySamples();
    const patients = today.length;
    const pending = today.filter(s => s.status === 'pending').length;
    const review = today.filter(s => s.status === 'review').length;
    const ready = today.filter(s => s.status === 'done').length;
    const revenue = today.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
    return { patients, pending, review, ready, revenue, pendingTotal: pending + review };
  }

  function renderStats() {
    const st = computeStats();
    $('statPatients').textContent = st.patients;
    $('statPending').textContent = st.pendingTotal;
    $('statReady').textContent = st.ready;
    $('statRevenue').textContent = st.revenue.toLocaleString('ar-EG');
    $('statPatientsFoot').textContent = st.patients > 0 ? `إجمالي المسجلين اليوم: ${st.patients}` : 'لا توجد تسجيلات اليوم';
    $('statPendingFoot').textContent = st.review > 0 ? `${st.review} عينة بانتظار المراجعة` : (st.pending > 0 ? 'جاري العمل على العينات' : 'لا توجد عينات معلقة');
    $('statReadyFoot').textContent = st.ready > 0 ? 'جاهزة للتسليم للمرضى' : 'لا توجد تقارير جاهزة بعد';
    $('statRevenueFoot').textContent = st.patients > 0 ? 'محسوب من فواتير اليوم' : '—';
  }

  function renderDashboardTable() {
    const filter = $('dashFilter').value;
    let rows = getTodaySamples().slice().sort((a,b) => (b.time || '').localeCompare(a.time || '') || b.id.localeCompare(a.id));
    if (filter !== 'all') rows = rows.filter(s => s.status === filter);
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / DASH_PAGE_SIZE));
    if (dashPage > pages) dashPage = pages;
    const start = (dashPage - 1) * DASH_PAGE_SIZE;
    const pageRows = rows.slice(start, start + DASH_PAGE_SIZE);
    const tbody = $('dashSamplesBody');
    if (pageRows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-row">لا توجد عينات مطابقة.</td></tr>`;
    } else {
      tbody.innerHTML = pageRows.map(s => {
        const action = s.status === 'done'
          ? `<button class="action-link" data-action="print-report" data-id="${escapeHtml(s.id)}">
               <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M7 8V3H17V8" stroke="currentColor" stroke-width="1.6"/><path d="M7 17H5C3.89543 17 3 16.1046 3 15V10C3 8.89543 3.89543 8 5 8H19C20.1046 8 21 8.89543 21 10V15C21 16.1046 20.1046 17 19 17H17" stroke="currentColor" stroke-width="1.6"/><rect x="7" y="14" width="10" height="7" rx="1" stroke="currentColor" stroke-width="1.6"/></svg>
               طباعة التقرير
             </button>`
          : `<button class="action-link muted" data-action="view-sample" data-id="${escapeHtml(s.id)}">
               <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M2 12C2 12 5 5 12 5C19 5 22 12 22 12C22 12 19 19 12 19C5 19 2 12 2 12Z" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="3" stroke="currentColor" stroke-width="1.6"/></svg>
               عرض التفاصيل
             </button>`;
        return `
          <tr>
            <td><span class="cell-id">${escapeHtml(s.id)}</span></td>
            <td>
              <div class="patient-cell">
                <span class="patient-avatar">${escapeHtml(initials(s.patient))}</span>
                <span class="patient-name">${escapeHtml(s.patient)}</span>
              </div>
            </td>
            <td class="test-type">${escapeHtml(s.test)}</td>
            <td>${statusBadge(s.status)}</td>
            <td class="time-cell">${escapeHtml(formatTimeISO(s.time))}</td>
            <td>${action}</td>
          </tr>`;
      }).join('');
    }
    const from = total === 0 ? 0 : start + 1;
    const to = Math.min(start + DASH_PAGE_SIZE, total);
    $('dashTableCount').innerHTML = `عرض <strong>${from} - ${to}</strong> من أصل <strong>${total}</strong> عينة اليوم`;
    const pager = $('dashPager');
    let html = '';
    html += `<button class="pager-btn" data-page="prev" ${dashPage <= 1 ? 'disabled' : ''}>‹</button>`;
    for (let p = 1; p <= pages; p++) {
      if (p <= 5 || p === pages) html += `<button class="pager-btn ${p === dashPage ? 'active' : ''}" data-page="${p}">${p}</button>`;
      else if (p === 6) html += `<span style="padding:0 4px;color:#999;">…</span>`;
    }
    html += `<button class="pager-btn" data-page="next" ${dashPage >= pages ? 'disabled' : ''}>›</button>`;
    pager.innerHTML = html;
  }

  function renderRecentPatients() {
    const list = $('recentPatientsList');
    const items = db.samples.slice().sort((a,b) => (b.date + b.time).localeCompare(a.date + a.time)).slice(0, 6);
    if (items.length === 0) {
      list.innerHTML = '<li class="recent-empty">لا يوجد مرضى مسجلون بعد.</li>';
      return;
    }
    list.innerHTML = items.map(s => `
      <li class="recent-item">
        <div>
          <span class="recent-name">${escapeHtml(s.patient)}</span>
          <span class="recent-meta">${escapeHtml(s.test)} • <span style="color:#5E8575;font-weight:700;">${escapeHtml(s.id)}</span></span>
        </div>
        <span class="recent-time">${escapeHtml(formatTimeISO(s.time))}</span>
      </li>
    `).join('');
  }

  function getResultSummaryText(s) {
    if (s.resultText && s.resultText.trim()) return s.resultText;
    return buildResultSummary(s);
  }

  function renderResultsPage() {
    const qv = ($('resultsSearch').value || '').trim().toLowerCase();
    let rows = db.samples.slice();
    rows.sort((a,b) => {
      const w = { pending: 0, review: 1, done: 2 };
      const dw = (w[a.status] ?? 9) - (w[b.status] ?? 9);
      if (dw !== 0) return dw;
      return (b.date + b.time).localeCompare(a.date + a.time);
    });
    if (qv) rows = rows.filter(s => (s.id + ' ' + s.patient + ' ' + s.test).toLowerCase().includes(qv));
    const tbody = $('resultsBody');
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-row">لا توجد عينات مطابقة.</td></tr>`;
    } else {
      tbody.innerHTML = rows.map(s => {
        const summary = getResultSummaryText(s);
        const hasAbnormal = (s.results || []).some(r => r.flag === 'H' || r.flag === 'L');
        const summaryHtml = summary
          ? `<span style="color:${hasAbnormal ? '#A35D4E' : '#4A5E55'};font-weight:600;">${escapeHtml(summary)}</span>`
          : '<span style="color:#A0A6A4;">— لم تُدخل بعد</span>';
        return `
        <tr>
          <td><span class="cell-id">${escapeHtml(s.id)}</span></td>
          <td>
            <div class="patient-cell">
              <span class="patient-avatar">${escapeHtml(initials(s.patient))}</span>
              <span class="patient-name">${escapeHtml(s.patient)}</span>
            </div>
          </td>
          <td class="test-type">${escapeHtml(s.test)}</td>
          <td>${statusBadge(s.status)}</td>
          <td class="result-summary-cell">${summaryHtml}</td>
          <td>
            <button class="action-link" data-action="edit-result" data-id="${escapeHtml(s.id)}">
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M12 20h9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
              إدخال / تعديل
            </button>
          </td>
        </tr>`;
      }).join('');
    }
    $('resultsCount').innerHTML = `إجمالي العينات: <strong>${rows.length}</strong>`;
  }

  function renderReportsPage() {
    const qv = ($('reportsSearch').value || '').trim().toLowerCase();
    let rows = db.samples.filter(s => s.status === 'done').slice().sort((a,b) => (b.date + b.time).localeCompare(a.date + a.time));
    if (qv) rows = rows.filter(s => (s.id + ' ' + s.patient + ' ' + s.test).toLowerCase().includes(qv));
    const tbody = $('reportsBody');
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" class="empty-row">لا توجد تقارير جاهزة للطباعة.</td></tr>`;
    } else {
      tbody.innerHTML = rows.map(s => `
        <tr>
          <td><span class="cell-id">${escapeHtml(s.id)}</span></td>
          <td>
            <div class="patient-cell">
              <span class="patient-avatar">${escapeHtml(initials(s.patient))}</span>
              <span class="patient-name">${escapeHtml(s.patient)}</span>
            </div>
          </td>
          <td class="test-type">${escapeHtml(s.test)}</td>
          <td class="time-cell">${escapeHtml(formatDateAr(s.date))} - ${escapeHtml(formatTimeISO(s.time))}</td>
          <td>
            <button class="action-link" data-action="print-report" data-id="${escapeHtml(s.id)}">
              <svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M7 8V3H17V8" stroke="currentColor" stroke-width="1.6"/><path d="M7 17H5C3.89543 17 3 16.1046 3 15V10C3 8.89543 3.89543 8 5 8H19C20.1046 8 21 8.89543 21 10V15C21 16.1046 20.1046 17 19 17H17" stroke="currentColor" stroke-width="1.6"/><rect x="7" y="14" width="10" height="7" rx="1" stroke="currentColor" stroke-width="1.6"/></svg>
              طباعة التقرير
            </button>
          </td>
        </tr>
      `).join('');
    }
    $('reportsCount').innerHTML = `عدد التقارير الجاهزة: <strong>${rows.length}</strong>`;
  }

  function renderInvoicesPage() {
    const today = todayISO();
    let rows = db.samples.slice().sort((a,b) => (b.date + b.time).localeCompare(a.date + a.time));
    rows.sort((a,b) => {
      const at = a.date === today ? 0 : 1;
      const bt = b.date === today ? 0 : 1;
      if (at !== bt) return at - bt;
      return (b.date + b.time).localeCompare(a.date + a.time);
    });
    const todayRows = rows.filter(s => s.date === today);
    const total = todayRows.reduce((sum, s) => sum + (Number(s.price) || 0), 0);
    const count = todayRows.length;
    const avg = count ? Math.round(total / count) : 0;
    $('invTotal').textContent = total.toLocaleString('ar-EG');
    $('invCount').textContent = count.toLocaleString('ar-EG');
    $('invAvg').textContent = avg.toLocaleString('ar-EG');
    const tbody = $('invoicesBody');
    if (rows.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" class="empty-row">لا توجد فواتير.</td></tr>`;
    } else {
      tbody.innerHTML = rows.map((s) => {
        const invNo = 'INV-' + s.id.replace('LAB-', '');
        return `
          <tr>
            <td><span class="cell-id">${escapeHtml(invNo)}</span></td>
            <td><span class="patient-name">${escapeHtml(s.patient)}</span></td>
            <td class="test-type">${escapeHtml(s.test)}</td>
            <td class="money-cell">${Number(s.price || 0).toLocaleString('ar-EG')} ج.م</td>
            <td class="time-cell">${escapeHtml(formatTimeISO(s.time))} ${s.date !== today ? `<span style="color:#A0A6A4;font-size:11px;">(${escapeHtml(s.date)})</span>` : ''}</td>
            <td><span class="badge paid"><span class="badge-dot"></span>مدفوعة</span></td>
          </tr>`;
      }).join('');
    }
    $('invoicesCount').innerHTML = `إجمالي الفواتير المعروضة: <strong>${rows.length}</strong>`;
  }

  function renderCatalogPage() {
    const qv = ($('catalogSearch').value || '').trim().toLowerCase();
    const groupF = ($('catalogGroup') ? $('catalogGroup').value : 'all');
    let rows = TEST_CATALOG.slice();
    if (groupF && groupF !== 'all') rows = rows.filter(t => t.group === groupF);
    if (qv) rows = rows.filter(t => (t.code + ' ' + t.name + ' ' + t.group + ' ' + (t.sampleType||'')).toLowerCase().includes(qv));
    const tbody = $('catalogBody');
    tbody.innerHTML = rows.map(t => `
      <tr>
        <td><span class="cell-id" style="direction:ltr;">${escapeHtml(t.code)}</span></td>
        <td><span class="patient-name">${escapeHtml(t.name)}</span></td>
        <td>${escapeHtml(t.group)}</td>
        <td>${escapeHtml(t.sampleType || '—')}</td>
        <td class="money-cell">${Number(t.price).toLocaleString('ar-EG')}</td>
        <td class="time-cell">${escapeHtml(t.tat || '—')}</td>
        <td style="text-align:center;"><span class="count-pill">${t.parameters.length}</span></td>
        <td><button class="action-link muted" data-action="view-test" data-code="${escapeHtml(t.code)}">عرض المكونات</button></td>
      </tr>
    `).join('');
    $('catalogCount').innerHTML = `عدد التحاليل: <strong>${rows.length}</strong>`;

    // fill group filter options once
    const sel = $('catalogGroup');
    if (sel && sel.options.length <= 1) {
      const groups = Array.from(new Set(TEST_CATALOG.map(t => t.group)));
      groups.forEach(g => {
        const opt = document.createElement('option');
        opt.value = g; opt.textContent = g;
        sel.appendChild(opt);
      });
    }
  }

  function viewTestDefinition(code) {
    const t = getTestByCode(code);
    if (!t) return;
    const rows = t.parameters.map(p => `
      <tr>
        <td style="font-weight:600;color:#2B302E;">${escapeHtml(p.name)}</td>
        <td style="direction:ltr;text-align:right;color:#6A716E;">${escapeHtml(p.unit || '—')}</td>
        <td style="color:#5B8A8B;font-weight:600;">${escapeHtml(p.ref || '—')}</td>
      </tr>
    `).join('');
    const body = `
      <div class="test-def-meta">
        <span class="test-def-chip"><strong>الكود:</strong> <span style="direction:ltr;display:inline-block;">${escapeHtml(t.code)}</span></span>
        <span class="test-def-chip"><strong>القسم:</strong> ${escapeHtml(t.group)}</span>
        <span class="test-def-chip"><strong>العينة:</strong> ${escapeHtml(t.sampleType || '—')}</span>
        <span class="test-def-chip"><strong>السعر:</strong> ${Number(t.price).toLocaleString('ar-EG')} ج.م</span>
      </div>
      <div class="table-wrap" style="margin-top:10px;">
        <table class="data-table mini-table">
          <thead><tr><th>المكوّن (Parameter)</th><th>الوحدة</th><th>المعدل الطبيعي (Reference)</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      <p class="ref-note">* المعدلات المرجعية إرشادية عامة للبالغين وقد تختلف حسب طريقة/جهاز المختبر والفئة العمرية.</p>
    `;
    openInfoModal(t.name, 'مكونات التحليل والمعدلات الطبيعية المرجعية.', body);
  }

  async function renderSettingsUsers() {
    const tbody = $('usersBody');
    const last = db.meta ? db.meta.lastBackup : null;
    const lastEl = $('lastBackupTime');
    if (lastEl) lastEl.textContent = last ? formatBackupTime(last) : 'لم يتم بعد';
    const note = $('backupNote');
    if (note) note.textContent = last ? ('آخر نسخة احتياطية: ' + formatBackupTime(last)) : 'آخر نسخة احتياطية: لم يتم بعد.';
    if (!tbody) return;
    if (!currentUser || currentUser.role !== 'admin') { tbody.innerHTML = ''; return; }
    const settingsPage = $('page-settings');
    if (settingsPage && !settingsPage.classList.contains('active')) return;
    let users = [];
    try {
      const res = await apiCall('/api/users');
      users = res.users || [];
    } catch (e) {
      users = [];
    }
    tbody.innerHTML = users.map(u => `
      <tr>
        <td>
          <div class="patient-cell">
            <span class="patient-avatar">${escapeHtml(u.avatar || initials(u.name))}</span>
            <span class="patient-name">${escapeHtml(u.name)}</span>
          </div>
        </td>
        <td><span class="cell-id" style="direction:ltr;text-align:right;">${escapeHtml(u.username)}</span></td>
        <td>${escapeHtml(u.roleLabel)}</td>
        <td><span class="badge done"><span class="badge-dot"></span>مفعّل</span></td>
        <td><button class="btn-secondary btn-table" type="button" data-action="change-password" data-user="${escapeHtml(u.username)}" data-name="${escapeHtml(u.name)}">تغيير كلمة المرور</button></td>
      </tr>
    `).join('');
  }

  function openPasswordModal(username, name) {
    const body = `
      <form id="passwordForm" novalidate>
        <p class="modal-text">تغيير كلمة المرور للمستخدم: <strong>${escapeHtml(name || username)}</strong> (<span style="direction:ltr;display:inline-block;">${escapeHtml(username)}</span>)</p>
        <div class="field">
          <label class="field-label" for="newPassword">كلمة المرور الجديدة</label>
          <div class="field-input-wrap">
            <input class="field-input" type="password" id="newPassword" autocomplete="new-password" placeholder="8 أحرف على الأقل" />
          </div>
        </div>
        <div class="field" style="margin-top:10px;">
          <label class="field-label" for="newPassword2">تأكيد كلمة المرور</label>
          <div class="field-input-wrap">
            <input class="field-input" type="password" id="newPassword2" autocomplete="new-password" placeholder="أعد كتابة كلمة المرور" />
          </div>
        </div>
        <div id="passwordMsg" class="form-msg" aria-live="polite"></div>
        <div style="display:flex;gap:10px;margin-top:14px;">
          <button class="btn-primary" type="submit" id="savePasswordBtn">حفظ كلمة المرور</button>
          <button class="btn-secondary" type="button" id="cancelPasswordBtn">إلغاء</button>
        </div>
      </form>`;
    openInfoModal('تغيير كلمة المرور', 'ستُلغى كل جلسات هذا المستخدم بعد التغيير.', body);
    const form = $('passwordForm');
    const msg = $('passwordMsg');
    $('cancelPasswordBtn').addEventListener('click', closeInfoModal);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      msg.className = 'form-msg';
      msg.textContent = '';
      const p1 = $('newPassword').value;
      const p2 = $('newPassword2').value;
      if (p1.length < 8) { msg.textContent = 'كلمة المرور يجب أن تكون 8 أحرف على الأقل.'; msg.className = 'form-msg show error'; return; }
      if (p1 !== p2) { msg.textContent = 'كلمتا المرور غير متطابقتين.'; msg.className = 'form-msg show error'; return; }
      const btn = $('savePasswordBtn');
      btn.disabled = true;
      try {
        await apiCall('/api/admin/users/' + encodeURIComponent(username) + '/password', { method: 'POST', body: { password: p1 } });
        closeInfoModal();
        renderSettingsUsers();
        toast('تم تحديث كلمة مرور ' + (name || username) + '.');
        if (currentUser && currentUser.username === username) {
          await logout();
          toast('تم تغيير كلمة مرورك. يرجى تسجيل الدخول من جديد.', 'warn');
        }
      } catch (err) {
        msg.textContent = err.message;
        msg.className = 'form-msg show error';
        btn.disabled = false;
      }
    });
  }

  function formatBackupTime(isoStr) {
    try {
      const d = new Date(isoStr);
      return d.toLocaleString('ar-EG', { year:'numeric', month:'short', day:'numeric', hour:'2-digit', minute:'2-digit' });
    } catch (e) { return isoStr; }
  }

  function populateTestSelect() {
    const sel = $('pTest');
    if (!sel) return;
    const current = sel.value;
    // keep first placeholder
    sel.innerHTML = '<option value="">اختر نوع التحليل...</option>';
    const groups = {};
    TEST_CATALOG.forEach(t => {
      if (!groups[t.group]) groups[t.group] = [];
      groups[t.group].push(t);
    });
    Object.keys(groups).forEach(g => {
      const og = document.createElement('optgroup');
      og.label = g;
      groups[g].forEach(t => {
        const opt = document.createElement('option');
        opt.value = t.code;
        opt.textContent = t.name + '  (' + t.code + ')';
        og.appendChild(opt);
      });
      sel.appendChild(og);
    });
    if (current) sel.value = current;
  }

  function renderAll() {
    populateTestSelect();
    renderStats();
    renderDashboardTable();
    renderRecentPatients();
    renderResultsPage();
    renderReportsPage();
    renderInvoicesPage();
    renderCatalogPage();
    renderSettingsUsers();
    updateLastUpdate();
  }

  function updateLastUpdate() {
    const el = $('lastUpdate');
    if (el) el.textContent = 'اليوم ' + nowTime();
  }

  // -------------------- NAVIGATION --------------------
  function showLogin() {
    $('loginScreen').style.display = '';
    $('appShell').style.display = 'none';
    document.body.classList.remove('app-mode');
  }
  function showApp() {
    $('loginScreen').style.display = 'none';
    $('appShell').style.display = 'flex';
    document.body.classList.add('app-mode');
  }
  function navigateTo(page) {
    const allowed = ['dashboard','patients','results','reports','invoices','catalog','settings'];
    if (!allowed.includes(page)) page = 'dashboard';
    if (page === 'settings' && (!currentUser || currentUser.role !== 'admin')) {
      toast('هذه الصفحة متاحة للأدمن فقط.', 'warn');
      page = 'dashboard';
    }
    qa('.nav-item').forEach(li => { li.classList.toggle('active', li.getAttribute('data-page') === page); });
    qa('.page').forEach(sec => { sec.classList.toggle('active', sec.id === 'page-' + page); });
    if (page === 'dashboard') { renderStats(); renderDashboardTable(); }
    if (page === 'patients') { renderRecentPatients(); }
    if (page === 'results') { renderResultsPage(); }
    if (page === 'reports') { renderReportsPage(); }
    if (page === 'invoices') { renderInvoicesPage(); }
    if (page === 'catalog') { renderCatalogPage(); }
    if (page === 'settings') { renderSettingsUsers(); }
    try { history.replaceState(null, '', '#'+page); } catch(e) { location.hash = '#'+page; }
    const main = document.querySelector('.main');
    if (main) main.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  function currentPage() {
    const h = (location.hash || '').replace('#','');
    return h || 'dashboard';
  }

  // -------------------- ACTIONS --------------------
  function openSearchModal() {
    $('searchModal').classList.add('show');
    $('searchModal').setAttribute('aria-hidden', 'false');
    $('globalSearchInput').value = '';
    $('globalSearchResults').innerHTML = '<div class="search-empty">اكتب رقم العينة أو اسم المريض لعرض النتائج.</div>';
    setTimeout(() => $('globalSearchInput').focus(), 50);
  }
  function closeSearchModal() {
    $('searchModal').classList.remove('show');
    $('searchModal').setAttribute('aria-hidden', 'true');
  }
  function openInfoModal(title, sub, bodyHtml, wide) {
    $('infoModalTitle').textContent = title || 'تنبيه';
    $('infoModalSub').textContent = sub || '';
    $('infoModalBody').innerHTML = bodyHtml || '';
    const modal = $('infoModal').querySelector('.modal');
    if (wide) modal.classList.add('modal-xl'); else modal.classList.remove('modal-xl');
    $('infoModal').classList.add('show');
    $('infoModal').setAttribute('aria-hidden', 'false');
  }
  function closeInfoModal() {
    $('infoModal').classList.remove('show');
    $('infoModal').setAttribute('aria-hidden', 'true');
  }

  function viewSample(id) {
    const s = db.samples.find(x => x.id === id);
    if (!s) { toast('لم يتم العثور على العينة.', 'error'); return; }
    const t = getTestByCodeOrName(s.testCode || s.test);
    const rows = (s.results && s.results.length > 0) ? s.results.map(r => {
      const flag = r.flag || (t ? computeFlag((t.parameters.find(p=>p.key===r.key)||{}), r.value, s.gender) : '');
      const flagCls = flag === 'H' ? 'flag-h' : (flag === 'L' ? 'flag-l' : 'flag-n');
      const flagTxt = flag === 'H' ? 'مرتفع ↑' : (flag === 'L' ? 'منخفض ↓' : 'طبيعي');
      const valEmpty = (r.value === '' || r.value === null || r.value === undefined);
      return `
        <tr class="${flag==='H'?'row-high':(flag==='L'?'row-low':'')}">
          <td style="font-weight:600;color:#2B302E;">${escapeHtml(r.name)}</td>
          <td class="result-val ${flag==='H'?'val-high':(flag==='L'?'val-low':'')}">${valEmpty ? '<span style="color:#A0A6A4;">—</span>' : escapeHtml(r.value)}</td>
          <td style="direction:ltr;text-align:right;color:#6A716E;">${escapeHtml(r.unit || '—')}</td>
          <td style="color:#5B8A8B;font-size:12.5px;">${escapeHtml(r.ref || '—')}</td>
          <td>${valEmpty ? '<span style="color:#A0A6A4;font-size:12px;">—</span>' : `<span class="flag ${flagCls}">${flagTxt}</span>`}</td>
        </tr>`;
    }).join('') : `<tr><td colspan="5" class="empty-row">لا توجد نتائج مُدخلة لهذا التحليل.</td></tr>`;

    const body = `
      <div class="sample-summary">
        <div class="sample-summary-grid">
          <div class="ss-item"><span class="ss-k">رقم العينة</span><span class="ss-v" style="direction:ltr;text-align:right;">${escapeHtml(s.id)}</span></div>
          <div class="ss-item"><span class="ss-k">اسم المريض</span><span class="ss-v">${escapeHtml(s.patient)}</span></div>
          <div class="ss-item"><span class="ss-k">العمر / النوع</span><span class="ss-v">${escapeHtml((s.age || '—') + ' / ' + (s.gender || '—'))}</span></div>
          <div class="ss-item"><span class="ss-k">التاريخ / الوقت</span><span class="ss-v">${escapeHtml(formatDateAr(s.date))} - ${escapeHtml(formatTimeISO(s.time))}</span></div>
          <div class="ss-item"><span class="ss-k">نوع التحليل</span><span class="ss-v">${escapeHtml(s.test)}</span></div>
          <div class="ss-item"><span class="ss-k">الحالة</span><span class="ss-v">${statusBadge(s.status)}</span></div>
        </div>
      </div>
      <div class="table-wrap" style="margin-top:14px;">
        <table class="data-table mini-table results-table">
          <thead><tr>
            <th>الاختبار (Test)</th>
            <th>النتيجة (Result)</th>
            <th>الوحدة (Unit)</th>
            <th>المعدل الطبيعي (Reference)</th>
            <th>الحالة</th>
          </tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
      ${s.notes ? `<div class="sample-notes"><strong>ملاحظات:</strong> ${escapeHtml(s.notes)}</div>` : ''}
      <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;">
        <button class="btn-primary" type="button" id="viewToEditBtn" data-id="${escapeHtml(s.id)}">إدخال / تعديل النتيجة</button>
        ${s.status === 'done' ? `<button class="btn-secondary" type="button" id="viewToPrintBtn" data-id="${escapeHtml(s.id)}">طباعة التقرير</button>` : ''}
      </div>
    `;
    openInfoModal('تفاصيل العينة والنتيجة', 'عرض نتيجة التحليل مقارنة بالمعدلات الطبيعية.', body, true);
    setTimeout(() => {
      const ebtn = $('viewToEditBtn');
      const pbtn = $('viewToPrintBtn');
      if (ebtn) ebtn.addEventListener('click', () => { closeInfoModal(); openEditResult(id); });
      if (pbtn) pbtn.addEventListener('click', () => { closeInfoModal(); printReport(id); });
    }, 0);
  }

  function openEditResult(id) {
    const s = db.samples.find(x => x.id === id);
    if (!s) { toast('لم يتم العثور على العينة.', 'error'); return; }
    const t = getTestByCodeOrName(s.testCode || s.test);
    // ensure results array matches test definition
    if (t) {
      const existing = Array.isArray(s.results) ? s.results : [];
      s.results = t.parameters.map(p => {
        const found = existing.find(r => r.key === p.key);
        return {
          key: p.key,
          name: p.name,
          value: found ? found.value : '',
          unit: p.unit || '',
          ref: p.ref || '',
          flag: found ? found.flag : ''
        };
      });
    } else if (!Array.isArray(s.results)) {
      s.results = [];
    }

    const paramRows = (t && t.parameters.length > 0) ? t.parameters.map(p => {
      const existing = (s.results || []).find(r => r.key === p.key);
      const val = existing ? (existing.value ?? '') : '';
      const flag = computeFlag(p, val, s.gender);
      const flagCls = flag === 'H' ? 'flag-h' : (flag === 'L' ? 'flag-l' : 'flag-n');
      const flagTxt = flag === 'H' ? 'مرتفع' : (flag === 'L' ? 'منخفض' : (val === '' ? '—' : 'طبيعي'));
      let inputHtml = '';
      if (p.type === 'select') {
        const opts = (p.options || []).map(o => `<option value="${escapeHtml(o)}" ${String(val)===String(o)?'selected':''}>${escapeHtml(o)}</option>`).join('');
        inputHtml = `<select class="result-input" data-key="${escapeHtml(p.key)}"><option value="">— اختر —</option>${opts}</select>`;
      } else if (p.type === 'text') {
        inputHtml = `<input class="result-input" data-key="${escapeHtml(p.key)}" type="text" value="${escapeHtml(val)}" placeholder="—" />`;
      } else {
        const step = p.step || '1';
        inputHtml = `<input class="result-input" data-key="${escapeHtml(p.key)}" type="number" step="${escapeHtml(step)}" value="${escapeHtml(val)}" placeholder="—" />`;
      }
      return `
        <tr class="res-row ${flag==='H'?'row-high':(flag==='L'?'row-low':'')}" data-row-key="${escapeHtml(p.key)}">
          <td style="font-weight:600;color:#2B302E;">${escapeHtml(p.name)}</td>
          <td>${inputHtml}</td>
          <td style="direction:ltr;text-align:right;color:#6A716E;">${escapeHtml(p.unit || '—')}</td>
          <td style="color:#5B8A8B;font-size:12.5px;">${escapeHtml(p.ref || '—')}</td>
          <td class="flag-cell"><span class="flag ${flagCls}" data-flag-for="${escapeHtml(p.key)}">${flagTxt}</span></td>
        </tr>`;
    }).join('') : `
        <tr><td colspan="5" class="empty-row">لا يوجد تعريف معاملات لهذا التحليل. يمكنك كتابة ملخص النتيجة أدناه.</td></tr>
    `;

    const body = `
      <div class="sample-summary compact">
        <div class="sample-summary-grid">
          <div class="ss-item"><span class="ss-k">رقم العينة</span><span class="ss-v" style="direction:ltr;text-align:right;">${escapeHtml(s.id)}</span></div>
          <div class="ss-item"><span class="ss-k">المريض</span><span class="ss-v">${escapeHtml(s.patient)} <span style="color:#7A827F;font-weight:500;">(${escapeHtml(s.gender || '—')}${s.age ? ' / ' + escapeHtml(s.age) + ' سنة' : ''})</span></span></div>
          <div class="ss-item"><span class="ss-k">التحليل</span><span class="ss-v">${escapeHtml(s.test)}</span></div>
          <div class="ss-item"><span class="ss-k">التاريخ</span><span class="ss-v">${escapeHtml(formatDateAr(s.date))} - ${escapeHtml(formatTimeISO(s.time))}</span></div>
        </div>
      </div>

      <div class="edit-topbar">
        <div class="field" style="margin:0;min-width:220px;">
          <label class="label" for="editStatus">حالة التحليل</label>
          <select class="input" id="editStatus">
            <option value="pending" ${s.status==='pending'?'selected':''}>قيد الفحص</option>
            <option value="review" ${s.status==='review'?'selected':''}>بانتظار المراجعة</option>
            <option value="done" ${s.status==='done'?'selected':''}>مكتمل</option>
          </select>
        </div>
        <div class="edit-hint">
          <svg viewBox="0 0 24 24" fill="none" width="16" height="16" aria-hidden="true"><circle cx="12" cy="12" r="9" stroke="currentColor" stroke-width="1.6"/><path d="M12 7v5l3 2" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
          <span>أدخل النتائج وسيتم تمييز القيم المرتفعة/المنخفضة تلقائيًا.</span>
        </div>
      </div>

      <div class="table-wrap" style="margin-top:14px;">
        <table class="data-table mini-table results-table entry-table">
          <thead><tr>
            <th style="min-width:220px;">الاختبار (Test)</th>
            <th style="min-width:140px;">النتيجة (Result)</th>
            <th>الوحدة</th>
            <th style="min-width:160px;">المعدل الطبيعي</th>
            <th style="min-width:100px;">الدلالة</th>
          </tr></thead>
          <tbody id="resultEntryBody">${paramRows}</tbody>
        </table>
      </div>

      <div class="field" style="margin-top:16px;">
        <label class="label" for="editNotes">ملاحظات / تعليق (يظهر في التقرير)</label>
        <textarea class="input input-textarea" id="editNotes" rows="2" placeholder="ملاحظات اختيارية...">${escapeHtml(s.notes || '')}</textarea>
      </div>

      <div style="display:flex;gap:10px;margin-top:16px;flex-wrap:wrap;align-items:center;">
        <button class="btn-primary" type="button" id="saveResultBtn">حفظ النتيجة</button>
        <button class="btn-secondary" type="button" id="saveAndPrintBtn">حفظ وطباعة التقرير</button>
        <button class="btn-ghost" type="button" id="cancelResultBtn">إلغاء</button>
      </div>
      <div id="editResultMsg" class="form-msg" aria-live="polite"></div>
    `;
    openInfoModal('إدخال نتائج التحليل', 'أدخل قيم النتائج لكل مكوّن من مكونات التحليل.', body, true);

    // bind live flag computation
    setTimeout(() => {
      const inputs = qa('.result-input', $('infoModalBody'));
      function updateFlagForInput(inp) {
        const key = inp.getAttribute('data-key');
        if (!t) return;
        const p = t.parameters.find(x => x.key === key);
        if (!p) return;
        const val = inp.value;
        const flag = computeFlag(p, val, s.gender);
        const flagEl = q(`[data-flag-for="${CSS.escape(key)}"]`, $('infoModalBody'));
        const row = q(`[data-row-key="${CSS.escape(key)}"]`, $('infoModalBody'));
        if (flagEl) {
          flagEl.className = 'flag ' + (flag === 'H' ? 'flag-h' : (flag === 'L' ? 'flag-l' : 'flag-n'));
          flagEl.textContent = flag === 'H' ? 'مرتفع' : (flag === 'L' ? 'منخفض' : (val === '' ? '—' : 'طبيعي'));
        }
        if (row) {
          row.classList.toggle('row-high', flag === 'H');
          row.classList.toggle('row-low', flag === 'L');
        }
      }
      inputs.forEach(inp => {
        inp.addEventListener('input', () => updateFlagForInput(inp));
        inp.addEventListener('change', () => updateFlagForInput(inp));
      });

      async function collectAndSave(doPrint) {
        const status = $('editStatus').value;
        const notes = $('editNotes').value.trim();
        // collect values
        const values = {};
        inputs.forEach(inp => { values[inp.getAttribute('data-key')] = inp.value; });
        const newResults = t ? t.parameters.map(p => {
          const raw = values[p.key] !== undefined ? values[p.key] : '';
          return { key: p.key, name: p.name, value: raw, unit: p.unit || '', ref: p.ref || '', flag: computeFlag(p, raw, s.gender) };
        }) : (s.results || []);

        const anyEntered = newResults.some(r => r.value !== '' && r.value !== null && r.value !== undefined);
        if (status === 'done' && !anyEntered) {
          const msg = $('editResultMsg');
          msg.textContent = 'يرجى إدخال نتيجة واحدة على الأقل قبل تعيين الحالة كمكتمل.';
          msg.className = 'form-msg show error';
          return;
        }
        const payload = {
          status: status,
          notes: notes,
          results: newResults,
          resultText: buildResultSummary({ results: newResults }),
          testCode: t ? t.code : (s.testCode || 'CUSTOM'),
          test: t ? t.name : s.test
        };
        const actionButtons = [$('saveResultBtn'), $('saveAndPrintBtn')].filter(Boolean);
        actionButtons.forEach(b => { b.disabled = true; });
        try {
          const res = await apiCall('/api/samples/' + encodeURIComponent(s.id), { method: 'PATCH', body: payload });
          Object.assign(s, res.sample);
          lastRevision = res.revision;
        } catch (err) {
          const msg = $('editResultMsg');
          if (msg) { msg.textContent = err.message; msg.className = 'form-msg show error'; }
          actionButtons.forEach(b => { b.disabled = false; });
          return;
        }
        closeInfoModal();
        renderAll();
        toast('تم حفظ نتيجة العينة ' + s.id + ' بنجاح.');
        if (doPrint) {
          if (s.status !== 'done') {
            toast('تم الحفظ. لا يمكن الطباعة قبل اكتمال الحالة.', 'warn');
          } else {
            setTimeout(() => printReport(s.id), 250);
          }
        }
      }

      const saveBtn = $('saveResultBtn');
      const savePrintBtn = $('saveAndPrintBtn');
      const cancelBtn = $('cancelResultBtn');
      if (saveBtn) saveBtn.addEventListener('click', () => collectAndSave(false));
      if (savePrintBtn) savePrintBtn.addEventListener('click', () => collectAndSave(true));
      if (cancelBtn) cancelBtn.addEventListener('click', closeInfoModal);
    }, 0);
  }

  function printReport(id) {
    const s = db.samples.find(x => x.id === id);
    if (!s) { toast('لم يتم العثور على العينة.', 'error'); return; }
    if (s.status !== 'done') { toast('لا يمكن طباعة التقرير قبل اكتمال النتيجة.', 'warn'); return; }
    const invNo = 'INV-' + s.id.replace('LAB-', '');
    const now = new Date();
    const printedAt = now.toLocaleString('ar-EG', { year:'numeric', month:'long', day:'numeric', hour:'2-digit', minute:'2-digit' });
    const t = getTestByCodeOrName(s.testCode || s.test);
    const rows = (s.results && s.results.length > 0) ? s.results.map(r => {
      const flag = r.flag || (t ? computeFlag((t.parameters.find(p=>p.key===r.key)||{}), r.value, s.gender) : '');
      const flagText = flag === 'H' ? 'مرتفع' : (flag === 'L' ? 'منخفض' : ((r.value === '' || r.value == null) ? '' : 'طبيعي'));
      const flagClass = flag === 'H' ? 'print-flag-h' : (flag === 'L' ? 'print-flag-l' : 'print-flag-n');
      const val = (r.value === '' || r.value == null) ? '—' : r.value;
      return `
        <tr class="${flag==='H'?'print-row-high':(flag==='L'?'print-row-low':'')}">
          <td>${escapeHtml(r.name)}</td>
          <td class="print-val ${flagClass}">${escapeHtml(val)}</td>
          <td style="direction:ltr;text-align:center;">${escapeHtml(r.unit || '')}</td>
          <td>${escapeHtml(r.ref || '')}</td>
          <td class="${flagClass}">${escapeHtml(flagText)}</td>
        </tr>`;
    }).join('') : `<tr><td colspan="5">${escapeHtml(s.resultText || '—')}</td></tr>`;

    const area = $('printArea');
    area.innerHTML = `
      <div class="print-report">
        <div class="print-header">
          <div class="print-brand">
            <div class="print-logo">
              <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" width="34" height="34">
                <path d="M9 3H15V8L20 18C20.6 19.2 19.8 20.5 18.5 20.5H5.5C4.2 20.5 3.4 19.2 4 18L9 8V3Z" stroke="#2F5647" stroke-width="1.4" stroke-linejoin="round"/>
                <path d="M9 3H15" stroke="#2F5647" stroke-width="1.4" stroke-linecap="round"/>
                <path d="M8 14H16" stroke="#5B8A8B" stroke-width="1.2" stroke-linecap="round"/>
              </svg>
            </div>
            <div>
              <h1 class="print-brand-name">صقر لاب</h1>
              <div class="print-brand-sub">Saqr Lab — معمل التحاليل الطبية</div>
              <div class="print-brand-sub">بإشراف: الدكتور عصام صقر</div>
            </div>
          </div>
          <div class="print-doc-meta">
            <p class="print-doc-title">تقرير نتيجة تحليل طبي</p>
            <div class="print-meta">رقم العينة: <strong style="direction:ltr;display:inline-block;">${escapeHtml(s.id)}</strong></div>
            <div class="print-meta">رقم الفاتورة: <strong style="direction:ltr;display:inline-block;">${escapeHtml(invNo)}</strong></div>
            <div class="print-meta">تاريخ الطباعة: ${escapeHtml(printedAt)}</div>
          </div>
        </div>

        <div class="print-section">
          <h3 class="print-section-title">بيانات المريض</h3>
          <div class="print-grid">
            <div class="print-field"><span class="k">اسم المريض:</span> <span class="v">${escapeHtml(s.patient)}</span></div>
            <div class="print-field"><span class="k">النوع / العمر:</span> <span class="v">${escapeHtml((s.gender || '—') + (s.age ? ' / ' + s.age + ' سنة' : ''))}</span></div>
            <div class="print-field"><span class="k">رقم الهاتف:</span> <span class="v" style="direction:ltr;display:inline-block;">${escapeHtml(s.phone || '—')}</span></div>
            <div class="print-field"><span class="k">تاريخ العينة:</span> <span class="v">${escapeHtml(formatDateAr(s.date))} - ${escapeHtml(formatTimeISO(s.time))}</span></div>
          </div>
        </div>

        <div class="print-section">
          <h3 class="print-section-title">نتيجة التحليل: ${escapeHtml(s.test)}</h3>
          <table class="print-table">
            <thead>
              <tr>
                <th>الاختبار (Test)</th>
                <th>النتيجة (Result)</th>
                <th>الوحدة (Unit)</th>
                <th>المعدل الطبيعي (Reference)</th>
                <th>الدلالة (Flag)</th>
              </tr>
            </thead>
            <tbody>${rows}</tbody>
          </table>
          ${s.notes ? `<p class="print-notes"><strong>ملاحظات:</strong> ${escapeHtml(s.notes)}</p>` : ''}
        </div>

        <div class="print-footer">
          <div class="print-sign">
            <div>فني المعمل</div>
            <div class="print-sign-line">التوقيع / الاسم</div>
          </div>
          <div class="print-sign">
            <div>مراجعة واعتماد</div>
            <div class="print-sign-line">د. عصام صقر</div>
          </div>
        </div>

        <div class="print-note">* هذا التقرير صادر من نظام صقر لاب لإدارة المختبرات. المعدلات المرجعية عامة وقد تختلف حسب الطريقة المستخدمة. يُرجى مراجعة الطبيب المختص لتفسير النتائج.</div>
      </div>
    `;
    window.print();
  }

  function exportInvoicesCSV() {
    const rows = db.samples.slice().sort((a,b) => (b.date + b.time).localeCompare(a.date + a.time));
    const header = ['رقم الفاتورة','رقم العينة','اسم المريض','التحليل','المبلغ','التاريخ','الوقت','الحالة'];
    const lines = [header.join(',')];
    rows.forEach(s => {
      const invNo = 'INV-' + s.id.replace('LAB-','');
      const vals = [invNo, s.id, s.patient, s.test, s.price, s.date, s.time, s.status];
      lines.push(vals.map(v => '"' + String(v ?? '').replace(/"/g,'""') + '"').join(','));
    });
    const bom = '\uFEFF';
    const blob = new Blob([bom + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'saqr-lab-invoices-' + todayISO() + '.csv';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast('تم تصدير الفواتير بنجاح.');
  }

  async function backupNow() {
    try {
      const payload = await apiCall('/api/admin/backup', { method: 'POST' });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'saqr-lab-backup-' + todayISO() + '.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
      db.meta.lastBackup = payload.exportedAt;
      renderSettingsUsers();
      showFormMsg('backupMsg', 'تم إنشاء النسخة الاحتياطية وتنزيلها بنجاح.', 'success');
      toast('تم إنشاء النسخة الاحتياطية.');
    } catch (e) {
      showFormMsg('backupMsg', e.message, 'error');
      toast(e.message, 'error');
    }
  }

  function restoreBackup() {
    const input = $('restoreBackupFile');
    if (input) input.click();
  }

  async function handleRestoreFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const samples = Array.isArray(parsed.samples) ? parsed.samples
        : (parsed.data && Array.isArray(parsed.data.samples) ? parsed.data.samples : null);
      if (!samples) throw new Error('الملف لا يحتوي على بيانات عينات صالحة.');
      if (!confirm('سيتم إضافة ' + samples.length + ' عينة من الملف إلى السيرفر (بدون حذف الموجود). هل تريد المتابعة؟')) return;
      const res = await apiCall('/api/admin/import', { method: 'POST', body: { samples: samples } });
      const state = res.state || null;
      if (state) {
        db = { meta: state.meta || {}, samples: state.samples || [] };
        lastRevision = state.revision;
      }
      renderAll();
      showFormMsg('backupMsg', 'تمت استعادة ' + (res.inserted || 0) + ' عينة من النسخة الاحتياطية بنجاح.', 'success');
      toast('تمت استعادة النسخة الاحتياطية.');
    } catch (e) {
      showFormMsg('backupMsg', e.message, 'error');
      toast(e.message, 'error');
    } finally {
      const input = $('restoreBackupFile');
      if (input) input.value = '';
    }
  }

  async function resetDemoData() {
    if (!confirm('هل أنت متأكد من إعادة ضبط البيانات التجريبية؟ سيتم حذف العينات الحالية على السيرفر واستبدالها بالبيانات التجريبية.')) return;
    try {
      const state = await apiCall('/api/admin/reset', { method: 'POST' });
      db = { meta: state.meta || {}, samples: state.samples || [] };
      lastRevision = state.revision;
      setSyncStatus(true);
      renderAll();
      showFormMsg('backupMsg', 'تمت إعادة ضبط البيانات التجريبية بنجاح.', 'success');
      toast('تمت إعادة ضبط البيانات.');
    } catch (e) {
      showFormMsg('backupMsg', e.message, 'error');
      toast(e.message, 'error');
    }
  }

  // -------------------- EVENTS --------------------
  function bindLogin() {
    const form = $('loginForm');
    const toggle = $('togglePass');
    const err = $('loginError');

    toggle.addEventListener('click', () => {
      const inp = $('password');
      inp.type = inp.type === 'password' ? 'text' : 'password';
    });
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.classList.remove('show'); err.textContent = '';
      const username = $('username').value.trim();
      const password = $('password').value;
      const remember = $('rememberMe').checked;
      if (!username || !password) {
        err.textContent = 'يرجى إدخال اسم المستخدم وكلمة المرور.';
        err.classList.add('show');
        return;
      }
      const btn = $('loginBtn');
      if (btn) btn.disabled = true;
      const res = await login(username, password, remember);
      if (!res.ok) {
        err.textContent = res.msg;
        err.classList.add('show');
        if (btn) btn.disabled = false;
        return;
      }
      currentUser = res.user;
      try {
        const state = await fetchState();
        db = { meta: state.meta || {}, samples: state.samples || [] };
        lastRevision = state.revision;
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.add('show');
        if (btn) btn.disabled = false;
        return;
      }
      if (btn) btn.disabled = false;
      onLoginSuccess();
    });
  }

  function onLoginSuccess() {
    showApp();
    hydrateHeader();
    applyRolePermissions();
    renderAll();
    const page = currentPage();
    navigateTo(page === 'login' ? 'dashboard' : page);
    startSync();
    setSyncStatus(true);
    toast('مرحبًا ' + currentUser.name);
  }

  function hydrateHeader() {
    const d = new Date();
    $('headerUserName').textContent = currentUser.name;
    $('headerUserRole').textContent = currentUser.roleLabel;
    $('headerAvatar').textContent = currentUser.avatar || initials(currentUser.name);
    $('headerGreg').textContent = formatGregorianLong(d);
    $('headerHijri').textContent = formatHijri(d);
  }

  function bindApp() {
    // nav
    qa('.nav-item[data-page]').forEach(li => {
      const a = li.querySelector('a');
      a.addEventListener('click', (e) => { e.preventDefault(); navigateTo(li.getAttribute('data-page')); });
    });
    $('logoutBtn').addEventListener('click', logout);

    // quick actions
    qa('[data-goto]').forEach(btn => {
      btn.addEventListener('click', () => {
        const page = btn.getAttribute('data-goto');
        navigateTo(page);
        if (btn.getAttribute('data-action') === 'new-patient') {
          setTimeout(() => { const n = $('pName'); if (n) n.focus(); }, 100);
        }
      });
    });

    // dashboard filter
    $('dashFilter').addEventListener('change', () => { dashPage = 1; renderDashboardTable(); });
    $('dashShowAll').addEventListener('click', () => { $('dashFilter').value = 'all'; dashPage = 1; renderDashboardTable(); });
    $('dashPager').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-page]');
      if (!btn) return;
      const val = btn.getAttribute('data-page');
      const filter = $('dashFilter').value;
      let rows = getTodaySamples().slice();
      if (filter !== 'all') rows = rows.filter(s => s.status === filter);
      const pages = Math.max(1, Math.ceil(rows.length / DASH_PAGE_SIZE));
      if (val === 'prev' && dashPage > 1) dashPage--;
      else if (val === 'next' && dashPage < pages) dashPage++;
      else if (!isNaN(parseInt(val, 10))) dashPage = parseInt(val, 10);
      renderDashboardTable();
    });

    // global delegated actions
    document.addEventListener('click', (e) => {
      const actionBtn = e.target.closest('[data-action]');
      if (!actionBtn) return;
      const action = actionBtn.getAttribute('data-action');
      const id = actionBtn.getAttribute('data-id');
      const code = actionBtn.getAttribute('data-code');
      if (action === 'change-password') openPasswordModal(actionBtn.getAttribute('data-user'), actionBtn.getAttribute('data-name'));
      else if (action === 'print-report') printReport(id);
      else if (action === 'view-sample') viewSample(id);
      else if (action === 'edit-result') openEditResult(id);
      else if (action === 'view-test') viewTestDefinition(code);
    });

    // patient form
    $('patientForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      clearFormMsg('patientFormMsg');
      const name = $('pName').value.trim();
      const phone = $('pPhone').value.trim();
      const age = $('pAge').value ? parseInt($('pAge').value, 10) : null;
      const gender = $('pGender').value;
      const testCode = $('pTest').value;
      const priceInput = $('pPrice').value;
      const notes = $('pNotes').value.trim();
      if (!name) { showFormMsg('patientFormMsg', 'يرجى إدخال اسم المريض.', 'error'); return; }
      if (!testCode) { showFormMsg('patientFormMsg', 'يرجى اختيار نوع التحليل.', 'error'); return; }
      const t = getTestByCode(testCode);
      const testName = t ? t.name : testCode;
      const price = priceInput !== '' ? Number(priceInput) : (t ? t.price : 0);
      const submitBtn = $('patientForm').querySelector('button[type="submit"]');
      if (submitBtn) submitBtn.disabled = true;
      try {
        const res = await apiCall('/api/samples', { method: 'POST', body: {
          patient: name, phone: phone, age: age, gender: gender,
          testCode: t ? t.code : 'CUSTOM',
          test: testName,
          status: 'pending',
          time: nowTimeISO(),
          date: todayISO(),
          price: price,
          results: t ? buildResultsForSample(t.code, {}, gender) : [],
          resultText: '',
          notes: notes
        } });
        db.samples.unshift(res.sample);
        lastRevision = res.revision;
        $('patientForm').reset();
        $('pGender').value = 'ذكر';
        renderAll();
        showFormMsg('patientFormMsg', `تم تسجيل المريض بنجاح. رقم العينة: ${res.sample.id}`, 'success');
        toast('تم تسجيل المريض: ' + res.sample.id);
      } catch (err) {
        showFormMsg('patientFormMsg', err.message, 'error');
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
    });

    // auto-fill price when test selected
    $('pTest').addEventListener('change', () => {
      const code = $('pTest').value;
      const t = getTestByCode(code);
      if (t) { $('pPrice').value = t.price; }
    });

    // search modal
    $('quickSearchBtn').addEventListener('click', openSearchModal);
    $('closeSearchModal').addEventListener('click', closeSearchModal);
    $('searchModal').addEventListener('click', (e) => { if (e.target === $('searchModal')) closeSearchModal(); });
    $('globalSearchInput').addEventListener('input', (e) => {
      const qv = e.target.value.trim().toLowerCase();
      const box = $('globalSearchResults');
      if (!qv) { box.innerHTML = '<div class="search-empty">اكتب رقم العينة أو اسم المريض لعرض النتائج.</div>'; return; }
      const rows = db.samples.filter(s => (s.id + ' ' + s.patient + ' ' + s.test).toLowerCase().includes(qv)).slice(0, 8);
      if (rows.length === 0) { box.innerHTML = '<div class="search-empty">لا توجد نتائج مطابقة.</div>'; return; }
      box.innerHTML = rows.map(s => `
        <div class="search-result-item">
          <div>
            <span class="sr-id">${escapeHtml(s.id)}</span>
            <span class="sr-name">${escapeHtml(s.patient)}</span>
            <div class="sr-meta">${escapeHtml(s.test)} • ${escapeHtml(formatTimeISO(s.time))}</div>
          </div>
          <div class="sr-status">
            ${statusBadge(s.status)}
            <div style="margin-top:8px;text-align:left;">
              <button class="action-link muted" data-action="view-sample" data-id="${escapeHtml(s.id)}" style="padding:0;">عرض</button>
            </div>
          </div>
        </div>
      `).join('');
    });

    // info modal
    $('closeInfoModal').addEventListener('click', closeInfoModal);
    $('infoModalOk').addEventListener('click', closeInfoModal);
    $('infoModal').addEventListener('click', (e) => { if (e.target === $('infoModal')) closeInfoModal(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { closeSearchModal(); closeInfoModal(); } });

    // searches
    $('resultsSearch').addEventListener('input', renderResultsPage);
    $('reportsSearch').addEventListener('input', renderReportsPage);
    $('catalogSearch').addEventListener('input', renderCatalogPage);
    const cg = $('catalogGroup');
    if (cg) cg.addEventListener('change', renderCatalogPage);

    // invoices / backup
    $('exportInvoicesBtn').addEventListener('click', exportInvoicesCSV);
    $('backupNowBtn').addEventListener('click', backupNow);
    $('resetDemoBtn').addEventListener('click', resetDemoData);
    $('restoreBackupBtn').addEventListener('click', restoreBackup);
    $('restoreBackupFile').addEventListener('change', (e) => {
      handleRestoreFile(e.target.files && e.target.files[0]);
    });
  }

  // -------------------- LIVE SYNC --------------------
  function setSyncStatus(online, message) {
    const text = $('syncStatus');
    const dot = $('syncDot');
    if (dot) dot.classList.toggle('offline', !online);
    if (!text) return;
    if (message) { text.textContent = message; return; }
    if (online) {
      const t = new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' });
      text.textContent = 'متصل بالسيرفر — آخر مزامنة ' + t;
    } else {
      text.textContent = 'تعذر الاتصال بالسيرفر — سيتم إعادة المحاولة';
    }
  }

  function startSync() {
    stopSync();
    syncTimer = setInterval(refreshFromServer, 7000);
    document.addEventListener('visibilitychange', onSyncVisibilityChange);
  }
  function stopSync() {
    if (syncTimer) { clearInterval(syncTimer); syncTimer = null; }
    document.removeEventListener('visibilitychange', onSyncVisibilityChange);
  }
  function onSyncVisibilityChange() {
    if (!document.hidden) refreshFromServer();
  }
  async function refreshFromServer() {
    if (!currentUser || document.hidden) return;
    if (document.querySelector('#infoModal.show, #searchModal.show')) return;
    try {
      const res = await apiCall('/api/samples');
      setSyncStatus(true);
      if (res.revision !== lastRevision) {
        lastRevision = res.revision;
        db.samples = res.samples || [];
        if (res.meta) db.meta = Object.assign({}, db.meta, res.meta);
        renderAll();
      }
    } catch (e) {
      if (!e.status || e.status >= 500) setSyncStatus(false);
    }
  }

  // -------------------- INIT --------------------
  async function init() {
    bindLogin();
    bindApp();
    const remembered = localStorage.getItem(REMEMBER_KEY);
    if (remembered) { $('username').value = remembered; $('rememberMe').checked = true; }
    try {
      const me = await apiCall('/api/auth/me');
      if (!me.user) {
        showLogin();
        setSyncStatus(true, 'متصل بالسيرفر — يرجى تسجيل الدخول');
        return;
      }
      currentUser = me.user;
      const state = await fetchState();
      db = { meta: state.meta || {}, samples: state.samples || [] };
      lastRevision = state.revision;
      showApp();
      hydrateHeader();
      applyRolePermissions();
      renderAll();
      const page = currentPage();
      navigateTo(page === 'login' ? 'dashboard' : page);
      startSync();
      setSyncStatus(true);
    } catch (e) {
      showLogin();
      if (e.offline || (e.status && e.status >= 500)) setSyncStatus(false);
      else setSyncStatus(true, 'متصل بالسيرفر — يرجى تسجيل الدخول');
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

})();
