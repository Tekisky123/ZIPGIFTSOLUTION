import { GrievancePortal } from '../../components/compliance/GrievancePortal';
import { LegalDocumentView } from '../../components/compliance/LegalDocumentView';

export default function GrievanceRedressalPage() {
  return (
    <LegalDocumentView
      slug="grievance-redressal"
      childrenBelowDocument={<GrievancePortal />}
    />
  );
}
