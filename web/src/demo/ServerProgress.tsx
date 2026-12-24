import { useTranslation } from 'react-i18next';
import { useDemo } from './server.ts';

/** How far the server has got. People choose somebody meanwhile, so the wait is hardly noticed. */
export function ServerProgress() {
  const { t } = useTranslation();
  const { news } = useDemo();

  if (news.kind === 'unsupported') {
    return <p className="demo-progress is-bad">{t('This browser window cannot run the demonstration. A private window often forbids it: open the page in an ordinary one.')}</p>;
  }
  if (news.kind === 'failed') {
    return (
      <p className="demo-progress is-bad" role="alert">
        {t('The server did not start.')} <button type="button" className="link-button" onClick={() => window.location.reload()}>{t('Start again')}</button>
      </p>
    );
  }
  const part = news.kind === 'downloading' ? news.done * 0.6 : news.kind === 'filling' ? 0.8 : 1;
  return (
    <div className={news.kind === 'ready' ? 'demo-progress is-ready' : 'demo-progress'}>
      <progress value={part} aria-label={t('Starting the server')} />
      <p role="status">{news.kind === 'ready' ? t('The server is running in your browser') : news.kind === 'filling' ? t('Filling in the sample data…') : t('Bringing the server to your browser…')}</p>
    </div>
  );
}
