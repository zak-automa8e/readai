import { useEffect, useState } from 'react';
import apiService from '@/services/apiService';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle, CheckCircle } from 'lucide-react';
import { useT } from '@/i18n';

export function BackendHealthCheck() {
  const { common: t } = useT();
  const [isBackendAvailable, setIsBackendAvailable] = useState<boolean | null>(null);
  const [checkAttempts, setCheckAttempts] = useState(0);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const checkBackendHealth = async () => {
      // checkHealth never throws: a failed request counts as unhealthy
      const isHealthy = await apiService.checkHealth();
      setIsBackendAvailable(isHealthy);
      setIsVisible(true);

      if (!isHealthy && checkAttempts < 3) {
        // Retry with increasing delay
        setTimeout(() => {
          setCheckAttempts(prev => prev + 1);
        }, 2000 + (checkAttempts * 1000));
      }
    };

    checkBackendHealth();
  }, [checkAttempts]);

  // Auto-hide the success alert after 5 seconds
  useEffect(() => {
    if (isBackendAvailable === true) {
      const timer = setTimeout(() => {
        setIsVisible(false);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [isBackendAvailable]);

  if (!isVisible) return null;

  return (
    <div className="fixed bottom-4 end-4 z-50 max-w-md">
      {isBackendAvailable === true && (
        <Alert className="bg-card border-primary">
          <CheckCircle className="h-4 w-4 text-primary" />
          <AlertTitle className="text-primary">{t.connected}</AlertTitle>
          <AlertDescription className="text-muted-foreground">
            {t.connectedBody}
          </AlertDescription>
        </Alert>
      )}
      
      {isBackendAvailable === false && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>{t.connectionError}</AlertTitle>
          <AlertDescription>
            {t.connectionBody}
            <div className="mt-2">
              <ul className="list-disc ps-5 text-sm">
                {t.connectionSteps.map((step) => <li key={step}>{step}</li>)}
              </ul>
            </div>
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
