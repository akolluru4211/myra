export const visualQuizChoices = {
  systems: ["The original event ID", "The retry timestamp", "The number of workers"],
  signals: ["6", "2", "18"],
  discrete: ["It visits nodes by hop count", "It visits nodes alphabetically", "It always follows the first branch to the end"],
  robotics: ["They prevent rapid switching near the boundary", "They change the sensor's units", "They make obstacle detection unnecessary"],
  communication: ["Reasoning", "The headline", "The claim alone"],
  placement: ["The feature and tests you actually ran", "An estimate presented as a measured result", "Only the project title"],
  ml: ["Recall", "Precision", "Accuracy"],
  vlsi: ["The longest register-to-register path with margins", "The shortest logic path alone", "The number of registers"],
  networking: ["No. It means a server replied.", "Yes. DNS returned no address.", "Yes. TLS never started."],
  git: ["No. You also need to push.", "Yes. Every commit uploads automatically.", "Yes. Creating a branch publishes it."],
  statistics: ["It stays at 16.", "It increases by 30.", "It changes to 22."],
} as const;
