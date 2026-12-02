import { useFetch, SkeletonList } from '../../components/ui';
import { api } from '../../lib/api';
import { Hero, Welcome, Stats, Programmes, WhyChoose, AdmissionsBanner, LatestNews, GalleryPreview, Testimonials, NewsletterBand } from '../../features/home/sections';
import { useDocumentMeta } from '../../hooks/useDocumentMeta';

export default function Home() {
  const state = useFetch(() => api.get('/public/home'), []);
  const d = state.data;
  useDocumentMeta({ title: d?.settings?.seo_title, description: d?.settings?.seo_description });
  if (state.loading) return <div className="section pt-40"><SkeletonList rows={5} /></div>;
  if (state.error) return <div className="section pt-40 text-center"><p>We could not load the homepage. Please refresh.</p></div>;
  return (
    <>
      <Hero settings={d.settings} />
      <Welcome settings={d.settings} page={d.pages.welcome} />
      <Stats settings={d.settings} />
      <Programmes programmes={d.programmes} />
      <WhyChoose />
      <AdmissionsBanner settings={d.settings} />
      <LatestNews news={d.news} />
      <GalleryPreview gallery={d.gallery} />
      <Testimonials items={d.testimonials} />
      <NewsletterBand />
    </>
  );
}
