// Ngarkohet në <head> pa defer: shënon që JavaScript punon, para se faqja të vizatohet.
// Pa këtë klasë, CSS-ja i shfaq të gjitha faqet njëra pas tjetrës (fallback pa JS).
document.documentElement.classList.replace('no-js', 'js');
