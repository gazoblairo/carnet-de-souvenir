(function () {
  'use strict';

  function initializePersonalMediaFloatingMenu() {
    const section = document.getElementById('multimedia');
    const button = document.getElementById('personalMediaFab');
    const panel = document.getElementById('personalMediaQuickMenu');
    const backgroundLayer = document.getElementById('personalMediaPageBackground');
    const menu = document.getElementById('personalMediaMenuView');
    const featureView = document.getElementById('personalMediaFeatureView');
    const featureContent = document.getElementById('personalMediaFeatureContent');
    const backButton = document.getElementById('personalMediaBack');
    const closeButton = document.getElementById('personalMediaClose');
    if (!section || !button || !panel || !menu || !featureView || !featureContent) return;

    // Keep the controls in the document body so the animated section cannot
    // become the containing block for the viewport-fixed button.
    document.body.append(button, ...(backgroundLayer ? [backgroundLayer] : []), panel);
    const featureCards = [...featureContent.querySelectorAll('[data-personal-feature-card]')];
    const prompt = document.getElementById('personalMediaCustomizePrompt');
    const customizeButton = document.getElementById('personalMediaCustomizeButton');
    const backgroundInput = document.getElementById('personalPageBackgroundInput');
    const backgroundChoose = document.getElementById('personalPageBackgroundChoose');
    const backgroundRemove = document.getElementById('personalPageBackgroundRemove');
    const backgroundPreview = document.getElementById('personalPageBackgroundPreview');
    const backgroundEmpty = document.getElementById('personalPageBackgroundEmpty');
    const backgroundStatus = document.getElementById('personalPageBackgroundStatus');

    function renderBackground() {
      const scope = window.LocalDataScope?.getContext?.();
      const features = scope ? window.LocalDataScope.read('mediaFeatures', {}) : {};
      const photoId = features?.personalPageBackgroundPhotoId;
      const photo = photoId ? window.PersonalMediaGallery?.findPhoto?.(photoId) : null;
      const hasPhoto = Boolean(photo?.src);
      if (hasPhoto) backgroundLayer?.style.setProperty('--personal-media-background-image', `url(${JSON.stringify(photo.src)})`);
      else backgroundLayer?.style.removeProperty('--personal-media-background-image');
      panel.classList.toggle('has-custom-background', hasPhoto);
      if (backgroundLayer) backgroundLayer.hidden = !hasPhoto || panel.hidden;
      if (prompt) prompt.hidden = hasPhoto;
      if (backgroundPreview) {
        backgroundPreview.hidden = !hasPhoto;
        if (hasPhoto) backgroundPreview.src = photo.src;
        else backgroundPreview.removeAttribute('src');
      }
      if (backgroundEmpty) backgroundEmpty.hidden = hasPhoto;
      if (backgroundRemove) backgroundRemove.disabled = !photoId;
      return { scope, photo, hasPhoto, hasReference: Boolean(photoId) };
    }

    async function importAndApplyBackground(input, status) {
      const file = input?.files?.[0];
      if (!file) return;
      const scope = window.LocalDataScope?.getContext?.();
      if (!scope) { if (status) status.textContent = 'Connectez-vous pour personnaliser cet espace.'; return; }
      if (status) status.textContent = 'Enregistrement de la photo…';
      if (backgroundChoose) backgroundChoose.disabled = true;
      if (customizeButton) customizeButton.disabled = true;
      try {
        const photos = await window.PersonalMediaGallery?.importFiles?.([file], input);
        if (!window.LocalDataScope?.isCurrent?.(scope)) throw new Error('Le compte a changé pendant le choix de la photo. Réessayez.');
        const photo = photos?.[0];
        if (!photo) throw new Error('La photo n’a pas pu être ajoutée à votre Galerie.');
        const features = window.LocalDataScope.read('mediaFeatures', {}) || {};
        const saved = window.LocalDataScope.write('mediaFeatures', { ...features, personalPageBackgroundPhotoId: String(photo.id) });
        if (!saved || !window.LocalDataScope.isCurrent(scope)) throw new Error('Impossible d’enregistrer cette personnalisation dans votre compte.');
        renderBackground();
        if (status) status.textContent = 'Votre photo est maintenant appliquée à votre espace.';
      } catch (error) {
        if (status) status.textContent = error?.message || 'Impossible d’enregistrer cette photo.';
      } finally {
        if (input) input.value = '';
        if (backgroundChoose) backgroundChoose.disabled = false;
        if (customizeButton) customizeButton.disabled = false;
      }
    }

    let previousBodyStyles = null;
    let savedScrollY = 0;
    function showPanel(view = 'menu') {
      if (view === 'menu') {
        renderBackground();
        delete panel.dataset.activeFeature;
        featureView.removeAttribute('aria-labelledby');
      }
      panel.hidden = false;
      if (backgroundLayer) backgroundLayer.hidden = !panel.classList.contains('has-custom-background');
      const featureSelected = view === 'feature';
      menu.hidden = featureSelected;
      featureView.hidden = !featureSelected;
      panel.classList.toggle('is-feature-active', featureSelected);
      button.setAttribute('aria-expanded', 'true');
      panel.classList.remove('is-opening');
      void panel.offsetWidth;
      panel.classList.add('is-opening');
      if (!featureSelected) panel.querySelector('#personalMediaPageTitle')?.focus({ preventScroll: true });
    }

    function closePanel() {
      if (panel.hidden) return;
      window.dispatchEvent(new Event('carnet:private-vault-close'));
      panel.hidden = true;
      if (backgroundLayer) backgroundLayer.hidden = true;
      menu.hidden = false;
      featureView.hidden = true;
      featureCards.forEach(card => { card.hidden = true; });
      panel.classList.remove('is-feature-active');
      delete panel.dataset.activeFeature;
      featureView.removeAttribute('aria-labelledby');
      button.setAttribute('aria-expanded', 'false');
      panel.classList.remove('is-opening');
      if (previousBodyStyles) {
        document.body.style.position = previousBodyStyles.position;
        document.body.style.top = previousBodyStyles.top;
        document.body.style.width = previousBodyStyles.width;
        document.body.style.overflow = previousBodyStyles.overflow;
        previousBodyStyles = null;
        window.scrollTo(0, savedScrollY);
      }
    }

    function suspendForPrivateGallery() {
      if (panel.hidden || panel.dataset.activeFeature !== 'private') return false;
      panel.hidden = true;
      if (backgroundLayer) backgroundLayer.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      if (previousBodyStyles) {
        document.body.style.position = previousBodyStyles.position;
        document.body.style.top = previousBodyStyles.top;
        document.body.style.width = previousBodyStyles.width;
        document.body.style.overflow = previousBodyStyles.overflow;
        previousBodyStyles = null;
        window.scrollTo(0, savedScrollY);
      }
      return true;
    }

    function returnToPrivateGallery() {
      if (panel.hidden && panel.dataset.activeFeature === 'private') {
        savedScrollY = window.scrollY;
        previousBodyStyles = {
          position: document.body.style.position,
          top: document.body.style.top,
          width: document.body.style.width,
          overflow: document.body.style.overflow
        };
        document.body.style.position = 'fixed';
        document.body.style.top = `-${savedScrollY}px`;
        document.body.style.width = '100%';
        document.body.style.overflow = 'hidden';
        showPanel('feature');
      }
    }

    window.CarnetPrivateGalleryNavigation = Object.freeze({
      suspend: suspendForPrivateGallery,
      resume: returnToPrivateGallery
    });

    button.addEventListener('click', () => {
      if (!panel.hidden) return;
      savedScrollY = window.scrollY;
      previousBodyStyles = {
        position: document.body.style.position,
        top: document.body.style.top,
        width: document.body.style.width,
        overflow: document.body.style.overflow
      };
      document.body.style.position = 'fixed';
      document.body.style.top = `-${savedScrollY}px`;
      document.body.style.width = '100%';
      document.body.style.overflow = 'hidden';
      showPanel('menu');
    });

    menu.addEventListener('click', event => {
      const option = event.target.closest('[data-open-personal-feature]');
      if (!option) return;
      const requestedFeature = option.dataset.openPersonalFeature;
      const selectedCard = featureCards.find(card => card.dataset.personalFeatureCard === requestedFeature);
      if (!selectedCard) return;
      window.dispatchEvent(new Event('carnet:private-vault-close'));
      featureCards.forEach(card => { card.hidden = card !== selectedCard; });
      panel.dataset.activeFeature = requestedFeature;
      featureView.setAttribute('aria-labelledby', selectedCard.querySelector('h3')?.id || 'personalMediaPageTitle');
      panel.scrollTop = 0;
      showPanel('feature');
      if (requestedFeature === 'private') window.dispatchEvent(new Event('carnet:private-vault-open'));
      (requestedFeature === 'private' ? selectedCard.querySelector('[data-private-vault-digit="0"]') : selectedCard.querySelector('input, select, textarea, button'))?.focus({ preventScroll: true });
    });

    backButton?.addEventListener('click', () => { window.dispatchEvent(new Event('carnet:private-vault-close')); showPanel('menu'); panel.scrollTop = 0; });
    closeButton?.addEventListener('click', closePanel);
    customizeButton?.addEventListener('click', () => { backgroundStatus.textContent = ''; backgroundInput?.click(); });
    backgroundChoose?.addEventListener('click', () => { backgroundStatus.textContent = ''; backgroundInput?.click(); });
    backgroundInput?.addEventListener('change', () => { void importAndApplyBackground(backgroundInput, backgroundStatus); });
    backgroundRemove?.addEventListener('click', () => {
      const current = renderBackground();
      if (!current.hasReference || !current.scope) return;
      if (!window.confirm('Retirer la photo d’arrière-plan de votre espace ? La photo originale restera dans la Galerie.')) return;
      const features = window.LocalDataScope.read('mediaFeatures', {}) || {};
      const { personalPageBackgroundPhotoId, ...remaining } = features;
      if (!window.LocalDataScope.write('mediaFeatures', remaining)) {
        backgroundStatus.textContent = 'Impossible de retirer la personnalisation.';
        return;
      }
      renderBackground();
      backgroundStatus.textContent = 'La photo a été retirée. Le message de personnalisation réapparaîtra à la prochaine ouverture.';
    });
    document.getElementById('mediaSettingsOpen')?.addEventListener('click', renderBackground);
    window.addEventListener('carnet:local-data-scope', renderBackground);
    window.addEventListener('carnet:local-data-locked', renderBackground);
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !panel.hidden) {
        closePanel();
        button.focus();
      }
    });

    function updateVisibility() {
      const visible = section.classList.contains('active');
      button.hidden = !visible;
      if (!visible) closePanel();
    }
    renderBackground();
    new MutationObserver(updateVisibility).observe(section, { attributes: true, attributeFilter: ['class'] });
    updateVisibility();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializePersonalMediaFloatingMenu, { once: true });
  } else {
    initializePersonalMediaFloatingMenu();
  }
})();
