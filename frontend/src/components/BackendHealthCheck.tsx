import { useEffect, useState } from 'react';
import apiService from '@/services/apiService';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { AlertCircle } from 'lucide-react';
import { useT } from '@/i18n';

export function BackendHealthCheck() {
  const { common: t } = useT();
  const [isBackendAvailable, setIsBackendAvailable] = useState<boolean | null>(null);
  const [checkAttempts, setCheckAttempts] = useState(0);

  useEffect(() => {
    const checkBackendHealth = async () => {
      // checkHealth never throws: a failed request counts as unhealthy
      const isHealthy = await apiService.checkHealth();
      setIsBackendAvailable(isHealthy);

      if (!isHealthy && checkAttempts < 3) {
        // Retry with increasing delay
        setTimeout(() => {
          setCheckAttempts(prev => prev + 1);
        }, 2000 + (checkAttempts * 1000));
      }
    };

    checkBackendHealth();
  }, [checkAttempts]);

  if (isBackendAvailable !== false) return null;

  return (
    <div className="fixed bottom-4 end-4 z-50 max-w-md">
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertTitle>{t.connectionError}</AlertTitle>
        <AlertDescription>{t.connectionBody}</AlertDescription>
      </Alert>
    </div>
  );
}
