import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { AppTextInput as TextInput } from '../components/AppTextInput';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import { formatApiError, mobileApiFetch } from '../lib/api';
import type { RootStackParamList } from '../navigation/types';
import { useMobileAuthStore } from '../stores/auth-store';
import { COLORS } from '../theme/colors';

type Props = NativeStackScreenProps<RootStackParamList, 'HelpCenter'>;

interface FaqItem {
  id: string;
  category: string;
  question: string;
  answer: string;
  relatedSlug: string;
}

interface BusinessConfig {
  legalBusinessName: string;
  brandName: string;
  entityType: string;
  partnershipFirmAddress: string;
  shopAddress: string;
  businessEmail: string;
  supportPhone: string;
  grievanceOfficerName: string;
  grievanceOfficerEmail: string;
  grievanceOfficerPhone: string;
  workingHours: string;
  deliveryServiceAreas: string;
  returnAddress: string;
  fssaiNumber: string | null;
  gstin: string | null;
}

interface LegalPageSummary {
  slug: string;
  title: string;
  summary: string | null;
  renderedMarkdown?: string;
  contentMarkdown?: string;
}

const GRIEVANCE_TOPICS = [
  { key: 'ORDER_NOT_DELIVERED', label: 'Not Delivered' },
  { key: 'DELAYED_DELIVERY', label: 'Delayed' },
  { key: 'DAMAGED_PRODUCT', label: 'Damaged Item' },
  { key: 'WRONG_PRODUCT_RECEIVED', label: 'Wrong Item' },
  { key: 'REFUND_PENDING', label: 'Refund Pending' },
  { key: 'OTHER', label: 'Other' },
] as const;

export function HelpCenterScreen({ route }: Props) {
  const user = useMobileAuthStore((s) => s.user);
  const [tab, setTab] = useState<'faqs' | 'policies' | 'business' | 'grievance'>(
    route.params?.initialTab ?? 'faqs',
  );
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState<BusinessConfig | null>(null);
  const [faqs, setFaqs] = useState<FaqItem[]>([]);
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [pages, setPages] = useState<LegalPageSummary[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string | null>(route.params?.slug ?? null);

  // Grievance submission state
  const [gName, setGName] = useState(user?.fullName ?? '');
  const [gEmail, setGEmail] = useState(user?.email ?? '');
  const [gPhone, setGPhone] = useState(user?.phone?.replace(/^\+91/, '') ?? '');
  const [gOrderRef, setGOrderRef] = useState('');
  const [gCategory, setGCategory] = useState<string>('ORDER_NOT_DELIVERED');
  const [gSubject, setGSubject] = useState('');
  const [gDesc, setGDesc] = useState('');
  const [submittingGrievance, setSubmittingGrievance] = useState(false);
  const [gFeedback, setGFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (route.params?.initialTab) setTab(route.params.initialTab);
    if (route.params?.slug) setSelectedSlug(route.params.slug);
  }, [route.params]);

  useEffect(() => {
    let active = true;
    Promise.all([
      mobileApiFetch<{ config: BusinessConfig; faqs: FaqItem[] }>('/compliance/business'),
      mobileApiFetch<{ pages?: LegalPageSummary[] } | LegalPageSummary[]>('/compliance/pages'),
    ])
      .then(([bizRes, pagesRes]) => {
        if (!active) return;
        if (bizRes.success && bizRes.data) {
          setConfig(bizRes.data.config);
          setFaqs(bizRes.data.faqs ?? []);
          if (bizRes.data.faqs?.[0]) setOpenFaqId(bizRes.data.faqs[0].id);
        }
        if (pagesRes.success && pagesRes.data) {
          const list = Array.isArray(pagesRes.data)
            ? pagesRes.data
            : Array.isArray(pagesRes.data.pages)
              ? pagesRes.data.pages
              : [];
          setPages(list);
          if (!selectedSlug && list[0]) {
            setSelectedSlug(list[0].slug);
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedPage = pages.find((p) => p.slug === selectedSlug) ?? pages[0] ?? null;

  async function handleSubmitGrievance() {
    setGFeedback(null);
    const cleanPhone = gPhone.replace(/\D/g, '').slice(-10);
    if (gName.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(gEmail.trim())) {
      setGFeedback({ type: 'err', text: 'Enter your name and a valid email address.' });
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
      setGFeedback({ type: 'err', text: 'Enter a valid 10-digit Indian mobile number.' });
      return;
    }
    if (gSubject.trim().length < 4 || gDesc.trim().length < 15) {
      setGFeedback({
        type: 'err',
        text: 'Enter a subject (4+ chars) and complaint details (15+ chars).',
      });
      return;
    }
    setSubmittingGrievance(true);
    try {
      const res = await mobileApiFetch<{ ticketNumber: string }>('/compliance/grievances', {
        method: 'POST',
        body: JSON.stringify({
          customerName: gName.trim(),
          customerEmail: gEmail.trim().toLowerCase(),
          customerPhone: cleanPhone,
          orderNumberRef: gOrderRef.trim() || undefined,
          category: gCategory,
          subject: gSubject.trim(),
          description: gDesc.trim(),
        }),
      });
      if (!res.success || !res.data) {
        setGFeedback({
          type: 'err',
          text: formatApiError(res.error, 'Could not submit grievance ticket.'),
        });
        return;
      }
      setGSubject('');
      setGDesc('');
      setGOrderRef('');
      setGFeedback({
        type: 'ok',
        text: `Ticket ${res.data.ticketNumber} submitted. We acknowledge within 48 hours.`,
      });
    } finally {
      setSubmittingGrievance(false);
    }
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['bottom']}>
      <View style={styles.tabBar}>
        {([
          ['faqs', 'FAQs'],
          ['policies', 'Terms & Policies'],
          ['business', 'Licenses'],
          ['grievance', 'Support'],
        ] as const).map(([key, label]) => (
          <TouchableOpacity
            key={key}
            onPress={() => setTab(key)}
            style={[styles.tabBtn, tab === key && styles.tabBtnActive]}
          >
            <Text style={[styles.tabText, tab === key && styles.tabTextActive]}>{label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={COLORS.navy900} style={{ marginTop: 28 }} />
      ) : (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {tab === 'faqs' ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Frequently Asked Questions ({faqs.length})</Text>
              {faqs.map((faq) => {
                const isOpen = openFaqId === faq.id;
                return (
                  <TouchableOpacity
                    key={faq.id}
                    onPress={() => setOpenFaqId(isOpen ? null : faq.id)}
                    style={styles.faqRow}
                  >
                    <Text style={styles.faqCat}>{faq.category}</Text>
                    <View style={styles.rowBetween}>
                      <Text style={styles.faqQ}>{faq.question}</Text>
                      <Text style={styles.faqToggle}>{isOpen ? '−' : '+'}</Text>
                    </View>
                    {isOpen ? <Text style={styles.faqA}>{faq.answer}</Text> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          ) : null}

          {tab === 'policies' ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                {pages.map((p) => {
                  const active = selectedSlug === p.slug;
                  return (
                    <TouchableOpacity
                      key={p.slug}
                      onPress={() => setSelectedSlug(p.slug)}
                      style={[styles.policyChip, active && styles.policyChipActive]}
                    >
                      <Text style={[styles.policyChipText, active && { color: COLORS.navy950 }]}>
                        {p.title}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <View style={styles.card}>
                {selectedPage ? (
                  <>
                    <Text style={styles.cardTitle}>{selectedPage.title}</Text>
                    {selectedPage.summary ? (
                      <Text style={styles.summaryBox}>{selectedPage.summary}</Text>
                    ) : null}
                    <Text selectable style={styles.bodyText}>
                      {(selectedPage.renderedMarkdown ?? selectedPage.contentMarkdown ?? '')
                        .replace(/^#+\s*/gm, '')
                        .replace(/\*\*/g, '')}
                    </Text>
                  </>
                ) : (
                  <Text style={styles.subText}>Select a policy above to read full terms.</Text>
                )}
              </View>
            </>
          ) : null}

          {tab === 'business' && config ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Business Registration &amp; Statutory Licenses</Text>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>Brand &amp; Legal Entity</Text>
                <Text style={styles.infoVal}>
                  {config.brandName} · {config.legalBusinessName}
                </Text>
                <Text style={styles.subText}>{config.entityType}</Text>
              </View>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>GSTIN &amp; FSSAI Licenses</Text>
                <Text style={styles.infoVal}>
                  GSTIN: {config.gstin ?? 'Pending / Composition Disclosure'}
                </Text>
                <Text style={styles.infoVal}>
                  FSSAI (Packaged Chocolates &amp; Food Gifts):{' '}
                  {config.fssaiNumber ?? 'Pending Verification'}
                </Text>
              </View>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>Flagship Shop &amp; Partnership Address</Text>
                <Text style={styles.infoVal}>{config.shopAddress}</Text>
                <Text style={styles.subText}>Registered: {config.partnershipFirmAddress}</Text>
              </View>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>Serviceable Areas &amp; Return Desk</Text>
                <Text style={styles.infoVal}>{config.deliveryServiceAreas}</Text>
                <Text style={styles.subText}>Returns: {config.returnAddress}</Text>
              </View>
              <View style={styles.infoBlock}>
                <Text style={styles.infoLabel}>Support Hours</Text>
                <Text style={styles.infoVal}>
                  {config.workingHours} · {config.supportPhone} · {config.businessEmail}
                </Text>
              </View>
            </View>
          ) : null}

          {tab === 'grievance' ? (
            <>
              {config ? (
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Customer Support &amp; Grievance Officer</Text>
                  <Text style={styles.infoVal}>Support: {config.supportPhone}</Text>
                  <Text style={styles.infoVal}>Email: {config.businessEmail}</Text>
                  <Text style={styles.subText}>Hours: {config.workingHours}</Text>
                  <View style={styles.divider} />
                  <Text style={styles.infoLabel}>
                    Statutory Grievance Officer (E-Commerce Rules, 2020)
                  </Text>
                  <Text style={styles.infoVal}>{config.grievanceOfficerName}</Text>
                  <Text style={styles.subText}>
                    {config.grievanceOfficerEmail} · {config.grievanceOfficerPhone}
                  </Text>
                  <Text style={styles.subText}>
                    Acknowledgement within 48 hrs · Final resolution within 30 days.
                  </Text>
                </View>
              ) : null}

              <View style={styles.card}>
                <Text style={styles.cardTitle}>Raise a Support / Grievance Ticket</Text>
                <View style={styles.topicWrap}>
                  {GRIEVANCE_TOPICS.map((t) => (
                    <TouchableOpacity
                      key={t.key}
                      onPress={() => setGCategory(t.key)}
                      style={[styles.topicChip, gCategory === t.key && styles.topicChipActive]}
                    >
                      <Text
                        style={[
                          styles.topicText,
                          gCategory === t.key && { color: COLORS.gold400 },
                        ]}
                      >
                        {t.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  placeholder="Full Name *"
                  value={gName}
                  onChangeText={setGName}
                  style={styles.input}
                />
                <TextInput
                  placeholder="Email Address *"
                  value={gEmail}
                  onChangeText={setGEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  style={styles.input}
                />
                <TextInput
                  placeholder="10-digit Mobile Number *"
                  value={gPhone}
                  onChangeText={setGPhone}
                  keyboardType="phone-pad"
                  maxLength={10}
                  style={styles.input}
                />
                <TextInput
                  placeholder="Order Number (Optional, e.g. GSO-...)"
                  value={gOrderRef}
                  onChangeText={setGOrderRef}
                  autoCapitalize="characters"
                  style={styles.input}
                />
                <TextInput
                  placeholder="Subject *"
                  value={gSubject}
                  onChangeText={setGSubject}
                  style={styles.input}
                />
                <TextInput
                  placeholder="Describe your issue (min 15 chars) *"
                  value={gDesc}
                  onChangeText={setGDesc}
                  multiline
                  style={[styles.input, { minHeight: 80 }]}
                />
                {gFeedback ? (
                  <View
                    style={[
                      styles.msgBox,
                      gFeedback.type === 'ok' ? styles.msgOk : styles.msgErr,
                    ]}
                  >
                    <Text
                      style={[
                        styles.msgText,
                        { color: gFeedback.type === 'ok' ? COLORS.emerald700 : COLORS.rose700 },
                      ]}
                    >
                      {gFeedback.text}
                    </Text>
                  </View>
                ) : null}
                <TouchableOpacity
                  onPress={() => void handleSubmitGrievance()}
                  disabled={submittingGrievance}
                  style={[styles.primaryBtn, submittingGrievance && { opacity: 0.6 }]}
                >
                  <Text style={styles.primaryBtnText}>
                    {submittingGrievance ? 'Submitting...' : 'Submit Grievance Ticket →'}
                  </Text>
                </TouchableOpacity>
              </View>
            </>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: COLORS.cream },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: COLORS.navy900,
    paddingHorizontal: 12,
    paddingBottom: 10,
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.navy800,
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: COLORS.gold500 },
  tabText: { fontSize: 11, fontWeight: '700', color: COLORS.navy100 },
  tabTextActive: { color: COLORS.navy950, fontWeight: '900' },
  scroll: {
    padding: 16,
    gap: 14,
    paddingBottom: 36,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.navy100,
    gap: 10,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy900 },
  subText: { fontSize: 12, color: COLORS.slate500, lineHeight: 18 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  faqRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.slate100,
    gap: 4,
  },
  faqCat: { fontSize: 10, fontWeight: '800', color: COLORS.gold600, textTransform: 'uppercase' },
  faqQ: { flex: 1, fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  faqToggle: { fontSize: 18, fontWeight: '800', color: COLORS.gold600 },
  faqA: { fontSize: 12, color: COLORS.slate700, lineHeight: 18, marginTop: 4 },
  policyChip: {
    backgroundColor: COLORS.white,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    paddingHorizontal: 13,
    paddingVertical: 8,
    marginRight: 8,
  },
  policyChipActive: { backgroundColor: COLORS.gold400, borderColor: COLORS.gold600 },
  policyChipText: { fontSize: 12, fontWeight: '700', color: COLORS.navy900 },
  summaryBox: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.navy900,
    backgroundColor: COLORS.gold50,
    padding: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.gold500,
  },
  bodyText: { fontSize: 12, color: COLORS.slate700, lineHeight: 19 },
  infoBlock: {
    backgroundColor: COLORS.cream,
    borderRadius: 10,
    padding: 10,
    borderWidth: 1,
    borderColor: COLORS.slate200,
    gap: 3,
  },
  infoLabel: { fontSize: 11, fontWeight: '800', color: COLORS.gold700 },
  infoVal: { fontSize: 13, fontWeight: '700', color: COLORS.navy900 },
  divider: { height: 1, backgroundColor: COLORS.slate100, marginVertical: 4 },
  topicWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  topicChip: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: COLORS.cream,
  },
  topicChipActive: { backgroundColor: COLORS.navy900, borderColor: COLORS.navy900 },
  topicText: { fontSize: 11, fontWeight: '700', color: COLORS.navy900 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.slate200,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    color: COLORS.navy900,
    backgroundColor: COLORS.cream,
  },
  msgBox: { borderRadius: 10, padding: 10, borderWidth: 1 },
  msgOk: { backgroundColor: COLORS.emerald50, borderColor: COLORS.emerald700 },
  msgErr: { backgroundColor: COLORS.rose50, borderColor: COLORS.rose700 },
  msgText: { fontSize: 12, fontWeight: '700' },
  primaryBtn: {
    backgroundColor: COLORS.navy900,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  primaryBtnText: { color: COLORS.gold400, fontSize: 13, fontWeight: '800' },
});
