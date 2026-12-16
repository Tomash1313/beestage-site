/* Anonymous consultation-form funnel events for the existing GA4 property. */
(function () {
  'use strict';

  function init() {
    var modal = document.getElementById('consultModal');
    if (!modal || modal.dataset.formAnalyticsAttached === '1') return;
    modal.dataset.formAnalyticsAttached = '1';

    var measurementId = 'G-032Q2C6K6S';
    var isOpen = modal.classList.contains('active');
    var hasStarted = false;
    var hasAttempted = false;

    function track(eventName, details) {
      if (typeof window.gtag !== 'function') return;
      var params = {
        send_to: measurementId,
        form_id: 'consultation',
        page_path: window.location.pathname
      };
      if (details) Object.assign(params, details);
      try { window.gtag('event', eventName, params); } catch (e) {}
    }

    function checkOpen() {
      var nowOpen = modal.classList.contains('active');
      if (nowOpen && !isOpen) {
        hasStarted = false;
        hasAttempted = false;
        track('consult_form_open');
      } else if (!nowOpen && isOpen) {
        track('consult_form_close', {
          form_started: hasStarted ? 1 : 0,
          submit_attempted: hasAttempted ? 1 : 0
        });
      }
      isOpen = nowOpen;
    }

    new MutationObserver(checkOpen).observe(modal, {
      attributes: true,
      attributeFilter: ['class']
    });
    if (isOpen) track('consult_form_open');

    function startOnce() {
      if (!modal.classList.contains('active') || hasStarted) return;
      hasStarted = true;
      track('consult_form_start');
    }

    modal.addEventListener('input', function (event) {
      if (event.target.closest('#ci-name, #ci-contact, #ci-msg')) startOnce();
    }, true);

    modal.addEventListener('click', function (event) {
      var option = event.target.closest('.custom-select-option');
      if (option && modal.contains(option)) startOnce();

      var submit = event.target.closest('#modal-submit-btn, .btn-consult[onclick*="submitConsultForm"]');
      if (!submit || !modal.contains(submit) || submit.disabled) return;
      hasAttempted = true;
      track('consult_form_submit_attempt');

      // The existing submit handler sets these classes synchronously on invalid input.
      setTimeout(function () {
        var invalidName = document.getElementById('cf-name')?.classList.contains('invalid');
        var invalidContact = document.getElementById('cf-contact')?.classList.contains('invalid');
        if (invalidName || invalidContact) {
          track('consult_form_validation_error', {
            error_field: invalidName ? 'name' : 'contact'
          });
        }
      }, 0);
    }, true);

    var errorMessage = document.getElementById('consult-err');
    if (errorMessage) {
      var errorVisible = errorMessage.style.display !== 'none';
      new MutationObserver(function () {
        var nowVisible = errorMessage.style.display !== 'none';
        if (nowVisible && !errorVisible) {
          track('consult_form_submit_error', {
            error_type: /could not accept/i.test(errorMessage.textContent) ? 'rejected' : 'unconfirmed'
          });
        }
        errorVisible = nowVisible;
      }).observe(errorMessage, {
        attributes: true,
        attributeFilter: ['style']
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
