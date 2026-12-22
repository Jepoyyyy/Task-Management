import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, Input } from '@/components/ui';
import { AsyncStateBoundary, FormField, PageHeader } from '@/components/shared';
import { WorkflowStagesEditor } from '@/features/settings/components/WorkflowStagesEditor';
import { useSettings, useUpdateSettings } from '@/features/settings/hooks/useSettings';

/**
 * Application Settings page (clean heading without subtitle, CLI binary path, Local REST API port, Workflow Stages CRUD).
 * @example
 * <SettingsPage />
 */
export function SettingsPage() {
  const { data: settings, isLoading, error, refetch } = useSettings();
  const updateSettings = useUpdateSettings();

  const [cliPath, setCliPath] = useState('');
  const [apiPort, setApiPort] = useState('43123');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (settings) {
      setCliPath(settings.cli_binary_path);
      setApiPort(String(settings.api_port));
    }
  }, [settings]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaveMessage(null);
    const portNum = Number(apiPort);
    if (!Number.isInteger(portNum) || portNum < 1024 || portNum > 65535) {
      setFormError('Port must be an integer between 1024 and 65535.');
      return;
    }
    try {
      await updateSettings.mutateAsync({
        cli_binary_path: cliPath.trim(),
        api_port: portNum,
      });
      setSaveMessage('Settings saved. Restart app if you changed the Local API port.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save settings');
    }
  };

  return (
    <div className="flex flex-col gap-6 p-8">
      <PageHeader
        title="Settings"
        actions={
          <Button
            type="submit"
            form="rtm-settings-form"
            isLoading={updateSettings.isPending}
          >
            Save Changes
          </Button>
        }
      />

      <AsyncStateBoundary
        isLoading={isLoading}
        error={error}
        onRetry={() => void refetch()}
      >
        <div className="flex flex-col gap-6">
          {settings?.api_port_error ? (
            <Card variant="outline-danger" padding="sm">
              <p className="text-xs font-semibold text-destructive">{settings.api_port_error}</p>
            </Card>
          ) : null}

          <Card padding="md">
            <form id="rtm-settings-form" onSubmit={(e) => void handleSave(e)} className="flex flex-col gap-4">
              <h2 className="text-base font-bold text-foreground">CLI &amp; Local HTTP REST API</h2>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                <div className="md:col-span-8">
                  <FormField
                    label="Default AI CLI Binary Path (agy / gemini / claude)"
                    hint={
                      settings && !settings.cli_binary_exists
                        ? 'Warning: configured CLI binary was not found or is not executable.'
                        : 'Spawned inside Embedded PTY Terminal for Workflow Milestone stages.'
                    }
                  >
                    <Input value={cliPath} onChange={(e) => setCliPath(e.target.value)} mono />
                  </FormField>
                </div>
                <div className="md:col-span-4">
                  <FormField
                    label="Local API Port (127.0.0.1 only)"
                    error={formError}
                  >
                    <Input
                      type="number"
                      value={apiPort}
                      onChange={(e) => setApiPort(e.target.value)}
                      mono
                      invalid={!!formError}
                    />
                  </FormField>
                </div>
              </div>

              {saveMessage ? (
                <p className="text-xs font-semibold text-success">{saveMessage}</p>
              ) : null}
            </form>
          </Card>

          <WorkflowStagesEditor />
        </div>
      </AsyncStateBoundary>
    </div>
  );
}
