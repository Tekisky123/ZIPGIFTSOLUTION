import { GrievancePortal } from '../../components/compliance/GrievancePortal';
import { LegalDocumentView } from '../../components/compliance/LegalDocumentView';

export default function GrievanceOfficerPage() {
  return (
    <LegalDocumentView
      slug="grievance-officer"
      childrenBelowDocument={<GrievancePortal />}
    />
  );
}
