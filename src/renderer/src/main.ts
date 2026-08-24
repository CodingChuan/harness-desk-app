import type { DesktopInfo, RuntimeStatus } from '../../shared/contracts';

const statusMessage = document.querySelector<HTMLElement>('#status-message');
const progress = document.querySelector<HTMLElement>('#progress');
const failure = document.querySelector<HTMLElement>('#failure');
const failureMessage = document.querySelector<HTMLElement>('#failure-message');
const failureDetails = document.querySelector<HTMLElement>('#failure-details');
const retryButton = document.querySelector<HTMLButtonElement>('#retry');
const openLogsButton = document.querySelector<HTMLButtonElement>('#open-logs');
const diagnostics = document.querySelector<HTMLElement>('#diagnostics-list');

function setText(element: HTMLElement | null, value: string): void {
  if (element) {
    element.textContent = value;
  }
}

function renderInfo(info: DesktopInfo): void {
  if (!diagnostics) {
    return;
  }
  const rows: Array<[string, string]> = [
    ['桌面版本', info.appVersion],
    ['Harness 版本', info.harnessVersion],
    ['Node 版本', info.nodeVersion],
    ['数据目录', info.dataDir],
    ['日志目录', info.logsDir],
    ['运行模式', info.packaged ? '已打包 EXE' : '开发模式']
  ];
  diagnostics.replaceChildren(
    ...rows.flatMap(([label, value]) => {
      const term = document.createElement('dt');
      term.textContent = label;
      const definition = document.createElement('dd');
      definition.textContent = value;
      return [term, definition];
    })
  );
}

function renderStatus(status: RuntimeStatus): void {
  setText(statusMessage, status.message);
  const isFailure = status.state === 'failed';
  const isWorking = status.state === 'starting' || status.state === 'stopping';
  if (progress) {
    progress.hidden = !isWorking;
  }
  if (failure) {
    failure.hidden = !isFailure;
  }
  if (retryButton) {
    retryButton.hidden = !isFailure;
    retryButton.disabled = false;
  }
  if (isFailure && status.failure) {
    setText(failureMessage, `${status.failure.code}: ${status.failure.message}`);
    if (failureDetails && status.failure.details) {
      failureDetails.hidden = false;
      failureDetails.textContent = status.failure.details;
    } else if (failureDetails) {
      failureDetails.hidden = true;
      failureDetails.textContent = '';
    }
  }
}

async function retry(): Promise<void> {
  if (!retryButton) {
    return;
  }
  retryButton.disabled = true;
  try {
    await window.desktop.retry();
  } catch (error) {
    renderStatus({
      state: 'failed',
      message: '无法重新启动 Harness。',
      failure: {
        code: 'RETRY_FAILED',
        message: error instanceof Error ? error.message : String(error)
      }
    });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  window.desktop.onStatus(renderStatus);
  retryButton?.addEventListener('click', () => void retry());
  openLogsButton?.addEventListener('click', () => void window.desktop.openLogs());
  void window.desktop
    .getInfo()
    .then(renderInfo)
    .catch(() => setText(statusMessage, '正在读取桌面运行信息…'));
});
